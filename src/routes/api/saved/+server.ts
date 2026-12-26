// Saved pages ("Pip's satchel"): list them, or put a new one by
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { prisma } from '$lib/server/db';
import { fetchPageInfo } from '$lib/server/rss';
import { hostOf, normalizeUrl } from '$lib/url';

/**
 * GET /api/saved
 * Every saved page, newest first
 */
export const GET: RequestHandler = async () => {
	try {
		const saved = await prisma.savedPage.findMany({ orderBy: { savedAt: 'desc' } });
		return json({ saved });
	} catch (error) {
		console.error('Error fetching saved pages:', error);
		return json({ error: 'Failed to fetch saved pages' }, { status: 500 });
	}
};

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/**
 * POST /api/saved
 * Body: { url, title?, siteName?, imageUrl?, readingTimeMinutes?, savedAt?, titleHint?, imageHint? }
 * With only a url (a pasted link), the page is looked up for its title and
 * picture. If that fails it's saved anyway, under the hints or its address.
 * Saving a page that's already there returns the one we have.
 */
export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json().catch(() => null);
		const url = typeof body?.url === 'string' ? normalizeUrl(body.url) : null;
		if (!url) {
			return json({ error: 'A web address is required' }, { status: 400 });
		}

		const existing = await prisma.savedPage.findUnique({ where: { url } });
		if (existing) return json({ page: existing, alreadySaved: true });

		let title = text(body.title);
		let siteName = text(body.siteName);
		let imageUrl = text(body.imageUrl);
		if (!title) {
			const info = await fetchPageInfo(url);
			title = info?.title ?? text(body.titleHint) ?? url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
			siteName ??= info?.siteName ?? null;
			imageUrl ??= info?.image?.url ?? normalizeUrl(text(body.imageHint) ?? '');
		}

		const savedAt = new Date(text(body.savedAt) ?? Date.now());
		const details = {
			title: title.slice(0, 500),
			siteName: siteName ?? hostOf(url),
			imageUrl,
			readingTimeMinutes: Number.isInteger(body.readingTimeMinutes) ? body.readingTimeMinutes : null,
			savedAt: isNaN(savedAt.getTime()) ? new Date() : savedAt
		};
		// Upsert, so a double click can't trip over the unique address
		const page = await prisma.savedPage.upsert({
			where: { url },
			create: { url, ...details },
			update: {}
		});
		return json({ page }, { status: 201 });
	} catch (error) {
		console.error('Error saving page:', error);
		return json({ error: 'Failed to save page' }, { status: 500 });
	}
};
