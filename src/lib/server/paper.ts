// Making up the day's paper: which stories go in, and what hour each one turns up
import { prisma } from './db';
import { getPreferences } from './preferences';
import { LEFT_OUT, scoreStories, type JudgedBy } from './scoring';

/** Two stories an hour, from one in the morning until eleven at night */
const PER_HOUR = 2;
const FIRST_HOUR = 1;
const MOST_STORIES = (24 - FIRST_HOUR) * PER_HOUR;

/** Most stories to weigh up for one paper, newest first */
const MOST_CANDIDATES = 300;

/** A small head start for stories already on the page, so changing his mind doesn't shuffle everything */
const ON_THE_PAGE = 0.1;

/** Each story already picked from a source counts a little against its next one */
const SAME_AGAIN = 0.03;

export interface Paper {
	created: number;
	/** null when today's paper was left as it was */
	judgedBy: JudgedBy | null;
}

let queue: Promise<unknown> = Promise.resolve();

/** One paper at a time, or two of them would trip over each other */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
	const result = queue.then(job);
	queue = result.catch(() => {});
	return result;
}

export function startOfToday(): Date {
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	return today;
}

/**
 * Pick today's stories to suit the gov'nor.
 * replace: pick again if there's already a paper (otherwise it's left alone)
 * reuse: allow stories from other days' papers too, however old
 */
export function makePaper(options: { replace?: boolean; reuse?: boolean } = {}): Promise<Paper> {
	return inTurn(() => make(options));
}

async function make({ replace = false, reuse = false }: { replace?: boolean; reuse?: boolean }): Promise<Paper> {
	const today = startOfToday();
	const current = await prisma.dailySlot.findMany({ where: { date: today } });
	if (current.length > 0 && !replace) {
		console.log(`📅 Today's paper is already made (${current.length} stories)`);
		return { created: 0, judgedBy: null };
	}

	const weekAgo = new Date(today);
	weekAgo.setDate(weekAgo.getDate() - 7);
	const stories = await prisma.article.findMany({
		where: {
			source: { enabled: true },
			// Not used on any other day. This holds for unused stories too.
			...(reuse ? {} : { fetchedAt: { gte: weekAgo }, dailySlots: { every: { date: today } } })
		},
		include: { source: true },
		orderBy: [{ fetchedAt: 'desc' }, { publishedAt: 'desc' }],
		take: MOST_CANDIDATES
	});

	const { scores, judgedBy } = await scoreStories(stories, await getPreferences());

	const hour = new Date().getHours();
	const onThePage = new Set(current.filter((slot) => slot.revealHour <= hour).map((slot) => slot.articleId));
	const picked = pick(
		stories
			.filter((story) => scores.get(story.id) !== LEFT_OUT)
			.map(({ id, sourceId }) => ({ id, sourceId, score: scores.get(id)! + (onThePage.has(id) ? ON_THE_PAGE : 0) }))
	);

	if (picked.length === 0) {
		console.log('📅 No stories to put in the paper, so leavin’ it as it is');
		return { created: 0, judgedBy: null };
	}

	// All at once, so the page is never caught half made
	await prisma.$transaction([
		...stories.map((story) =>
			prisma.article.update({ where: { id: story.id }, data: { relevanceScore: scores.get(story.id)! } })
		),
		prisma.dailySlot.deleteMany({ where: { date: today } }),
		prisma.dailySlot.createMany({
			data: picked.map((story, position) => ({
				date: today,
				articleId: story.id,
				position,
				revealHour: FIRST_HOUR + Math.floor(position / PER_HOUR)
			}))
		})
	]);
	console.log(`📅 Made today's paper: ${picked.length} of ${stories.length} stories (judged by ${judgedBy})`);
	return { created: picked.length, judgedBy };
}

/** Best first, but going easy on any one source so it doesn't take over */
function pick<T extends { sourceId: string; score: number }>(stories: T[]): T[] {
	const left = [...stories];
	const taken = new Map<string, number>();
	const picked: T[] = [];
	while (left.length > 0 && picked.length < MOST_STORIES) {
		let best = 0;
		let bestScore = -Infinity;
		left.forEach((story, i) => {
			const score = story.score - SAME_AGAIN * (taken.get(story.sourceId) ?? 0);
			if (score > bestScore) [best, bestScore] = [i, score];
		});
		const [story] = left.splice(best, 1);
		taken.set(story.sourceId, (taken.get(story.sourceId) ?? 0) + 1);
		picked.push(story);
	}
	return picked;
}
