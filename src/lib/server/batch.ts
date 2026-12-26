// Nightly batch job: RSS fetching, article storage, scoring, and briefing generation
// Run with: bun run batch

import { prisma } from './db';
import { fetchAndParseFeed, resolveFeed, fetchPageImage, cleanHtml, type FeedItem, type ParsedFeed } from './rss';
import { generateCrayonDrawing } from './replicate';
import { generateDailyBriefing } from './claude';
import { makePaper, startOfToday, type Paper } from './paper';

// Crayon generation configuration
const CRAYON_DELAY_MS = 2000; // Delay between image generation requests to avoid rate limiting

/**
 * Sleep for a specified number of milliseconds
 */
function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Main batch job entry point
 */
async function main() {
	console.log('=== Newsboy Batch Job Started ===');
	console.log(`Time: ${new Date().toISOString()}`);

	try {
		await fetchAllFeeds();
		await makePaper({ replace: true });
		await generateCrayonDrawingsForToday();
		await generateBriefingForToday();
		console.log('\n=== Batch Job Completed Successfully ===');
	} catch (error) {
		console.error('\n=== Batch Job Failed ===');
		console.error(error);
		process.exit(1);
	}
}

/**
 * Pick a card layout from the image's shape
 */
function chooseDisplayMode(
	contentType: string,
	imageUrl: string | undefined | null,
	width?: number | null,
	height?: number | null
): string {
	if (!imageUrl) return 'crayon'; // No image - Pip draws one (if crayons are enabled)
	if (contentType === 'webcomic') return width && width > 800 ? 'wide' : 'standard';
	if (width && height) {
		const ratio = width / height;
		if (ratio > 1.5) return 'wide';
		if (ratio < 0.7) return 'tall';
	}
	return 'standard';
}

/**
 * Fix up articles stored in the last few days: re-clean excerpts that still
 * contain HTML or entities, and find page images for ones that have none.
 */
async function repairRecentArticles() {
	const since = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
	const articles = await prisma.article.findMany({
		where: { fetchedAt: { gte: since } },
		select: { id: true, url: true, excerpt: true, heroImageUrl: true, crayonImageUrl: true, contentType: true }
	});

	let images = 0;
	let excerpts = 0;
	for (const article of articles) {
		const data: Record<string, unknown> = {};

		if (article.excerpt && /[<&]/.test(article.excerpt)) {
			const cleaned = cleanHtml(article.excerpt);
			if (cleaned !== article.excerpt) {
				data.excerpt = cleaned;
				excerpts++;
			}
		}

		if (!article.heroImageUrl && !article.crayonImageUrl) {
			const pageImage = await fetchPageImage(article.url);
			if (pageImage) {
				data.heroImageUrl = pageImage.url;
				data.imageWidth = pageImage.width ?? null;
				data.imageHeight = pageImage.height ?? null;
				data.displayMode = chooseDisplayMode(article.contentType, pageImage.url, pageImage.width, pageImage.height);
				images++;
			}
		}

		if (Object.keys(data).length > 0) {
			await prisma.article.update({ where: { id: article.id }, data }).catch(() => {});
		}
	}
	if (images || excerpts) {
		console.log(`\n🖼️  Repaired recent articles: ${images} images found, ${excerpts} excerpts cleaned`);
	}
}

/**
 * Fetch all enabled RSS feeds and store new articles
 */
async function fetchAllFeeds() {
	// Get all enabled sources
	const sources = await prisma.source.findMany({
		where: { enabled: true },
		orderBy: { name: 'asc' }
	});

	console.log(`\nFound ${sources.length} enabled sources`);

	let totalNew = 0;
	let totalSkipped = 0;
	let totalErrors = 0;

	// Process each source
	for (const source of sources) {
		try {
			console.log(`\n📰 Fetching: ${source.name}`);
			console.log(`   URL: ${source.feedUrl}`);

			let feed: ParsedFeed;
			let feedUrl = source.feedUrl;
			try {
				feed = await fetchAndParseFeed(source.feedUrl);
			} catch (fetchError) {
				// The saved URL may be a website rather than a feed (or the feed moved).
				// Try discovering the real feed and repair the source if that works.
				const resolved = await resolveFeed(source.siteUrl || source.feedUrl).catch(() => null);
				if (!resolved || resolved.feedUrl === source.feedUrl) throw fetchError;
				feed = resolved.feed;
				feedUrl = resolved.feedUrl;
				console.log(`   🔧 Found the real feed: ${feedUrl}`);
			}
			console.log(`   Found ${feed.items.length} items in feed`);

			// Record success, the feed's own title, and any repaired URL
			await prisma.source.update({
				where: { id: source.id },
				data: {
					name: feed.feedTitle || source.name,
					feedUrl,
					siteUrl: source.siteUrl || (feedUrl !== source.feedUrl ? source.feedUrl : feed.siteUrl) || null,
					lastFetchedAt: new Date(),
					lastError: feed.items.length === 0 ? 'Feed has no items' : null,
					lastItemCount: feed.items.length
				}
			});

			// Store each article
			let newCount = 0;
			let skippedCount = 0;

			for (const item of feed.items) {
				const stored = await storeArticle(source.id, source.contentType, item);
				if (stored) {
					newCount++;
				} else {
					skippedCount++;
				}
			}

			console.log(`   ✅ ${newCount} new articles, ${skippedCount} already exist`);
			totalNew += newCount;
			totalSkipped += skippedCount;

		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			console.error(`   ❌ Error fetching ${source.name}:`, message);
			await prisma.source
				.update({ where: { id: source.id }, data: { lastFetchedAt: new Date(), lastError: message } })
				.catch(() => {});
			totalErrors++;
		}
	}

	await repairRecentArticles();

	console.log('\n--- Summary ---');
	console.log(`New articles: ${totalNew}`);
	console.log(`Skipped (duplicates): ${totalSkipped}`);
	console.log(`Errors: ${totalErrors}`);
}

/**
 * Store an article in the database (skip if URL already exists)
 */
async function storeArticle(
	sourceId: string,
	sourceContentType: string,
	item: FeedItem
): Promise<boolean> {
	try {
		// Check if article already exists
		const existing = await prisma.article.findUnique({
			where: { url: item.url }
		});

		if (existing) {
			return false; // Already exists, skip
		}

		// Determine content type for this article
		const contentType = sourceContentType === 'mixed' ? 'article' : sourceContentType;

		// Feeds often lack images, or only have a logo/ad buried in the body.
		// The article page's og:image is usually the real preview image.
		let imageUrl = item.imageUrl;
		let imageWidth = item.imageWidth;
		let imageHeight = item.imageHeight;
		if (!imageUrl || item.imageFromBody) {
			const pageImage = await fetchPageImage(item.url);
			if (pageImage) {
				imageUrl = pageImage.url;
				imageWidth = pageImage.width;
				imageHeight = pageImage.height;
			}
		}

		const displayMode = chooseDisplayMode(contentType, imageUrl, imageWidth, imageHeight);

		// Create the article
		await prisma.article.create({
			data: {
				url: item.url,
				title: item.title,
				sourceId,
				publishedAt: item.publishedAt,
				contentType,
				heroImageUrl: imageUrl,
				imageWidth,
				imageHeight,
				displayMode,
				excerpt: item.excerpt,
				relevanceScore: 0 // Scored when the paper is made
			}
		});

		return true; // Successfully stored new article
	} catch (error) {
		console.error(`   ⚠️  Error storing article "${item.title}":`, error instanceof Error ? error.message : error);
		return false;
	}
}

/**
 * Generate crayon drawings for articles in today's slots that need them
 */
async function generateCrayonDrawingsForToday() {
	if (process.env.CRAYON_GENERATION_ENABLED !== 'true') return 0;

	console.log('\n🖍️  Generating crayon drawings for today\'s image-less articles...');

	const today = new Date();
	today.setHours(0, 0, 0, 0);

	const slotsNeedingCrayons = await prisma.dailySlot.findMany({
		where: { date: today },
		include: {
			article: {
				select: {
					id: true,
					title: true,
					heroImageUrl: true,
					crayonImageUrl: true,
					displayMode: true
				}
			}
		}
	});

	const articlesNeedingCrayons = slotsNeedingCrayons
		.map((slot) => slot.article)
		.filter((article) => !article.heroImageUrl && !article.crayonImageUrl);

	if (articlesNeedingCrayons.length === 0) {
		console.log('   ℹ️  No articles need crayon drawings');
		return 0;
	}

	console.log(`   Found ${articlesNeedingCrayons.length} article${articlesNeedingCrayons.length > 1 ? 's' : ''} needing crayon drawings`);
	console.log(`   ⏱️  Processing with ${CRAYON_DELAY_MS}ms delay between requests to avoid rate limiting`);

	let successCount = 0;

	for (let i = 0; i < articlesNeedingCrayons.length; i++) {
		const article = articlesNeedingCrayons[i];
		console.log(`\n   📰 [${i + 1}/${articlesNeedingCrayons.length}] "${article.title.substring(0, 60)}${article.title.length > 60 ? '...' : ''}"`);

		const crayonUrl = await generateCrayonDrawing(article.title);

		if (crayonUrl) {
			await prisma.article.update({
				where: { id: article.id },
				data: {
					crayonImageUrl: crayonUrl,
					displayMode: 'crayon'
				}
			});
			successCount++;
		}

		// Add delay between requests (except after the last one)
		if (i < articlesNeedingCrayons.length - 1) {
			console.log(`   ⏳ Waiting ${CRAYON_DELAY_MS}ms before next request...`);
			await sleep(CRAYON_DELAY_MS);
		}
	}

	console.log(`\n   🎨 Crayon generation complete: ${successCount} succeeded`);
	return successCount;
}

/**
 * Generate Pip's daily briefing for today's top articles
 */
async function generateBriefingForToday() {
	console.log('\n📰 Generating Pip\'s briefing for today...');

	const today = new Date();
	today.setHours(0, 0, 0, 0);

	// Delete existing briefing for today if it exists
	await prisma.dailyBriefing.deleteMany({
		where: { date: today }
	});

	// Get today's slots ordered by position to find the top 3 articles
	const todaySlots = await prisma.dailySlot.findMany({
		where: { date: today },
		include: {
			article: {
				select: {
					id: true,
					title: true,
					excerpt: true,
					url: true
				}
			}
		},
		orderBy: { position: 'asc' },
		take: 3
	});

	if (todaySlots.length === 0) {
		console.log('   ⚠️  No articles found for today');
		return;
	}

	console.log(`   Found ${todaySlots.length} article(s) for briefing`);

	const articles = todaySlots.map((slot) => ({
		title: slot.article.title,
		excerpt: slot.article.excerpt,
		url: slot.article.url
	}));

	console.log('   🤖 Calling Claude API to generate Pip\'s briefing...');
	const pipSummary = await generateDailyBriefing(articles);

	await prisma.dailyBriefing.create({
		data: {
			date: today,
			pipSummary,
			featuredArticleIds: JSON.stringify(todaySlots.map((slot) => slot.article.id))
		}
	});

	console.log('   ✅ Daily briefing generated and saved for today');
	console.log(`   Preview: "${pipSummary.substring(0, 100)}..."`);
}

/**
 * Pick today's stories again after the gov'nor's tastes change.
 * Pip's briefing is only redone if one of its picks has dropped out of the paper.
 */
async function repickForNewTastes(): Promise<Paper> {
	const paper = await makePaper({ replace: true });
	const today = startOfToday();
	const briefing = await prisma.dailyBriefing.findUnique({ where: { date: today } });
	if (paper.created > 0 && briefing) {
		const picks: string[] = JSON.parse(briefing.featuredArticleIds);
		const stillIn = await prisma.dailySlot.count({ where: { date: today, articleId: { in: picks } } });
		if (stillIn < picks.length) await generateBriefingForToday();
	}
	return paper;
}

// Run if this file is executed directly
if (import.meta.main) {
	main();
}

export {
	fetchAllFeeds,
	storeArticle,
	generateCrayonDrawingsForToday,
	generateBriefingForToday,
	repickForNewTastes
};
