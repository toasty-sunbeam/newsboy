// Tell Pip what you'd like to read
import { json } from '@sveltejs/kit';
import Anthropic from '@anthropic-ai/sdk';
import type { RequestHandler } from './$types';
import { prisma } from '$lib/server/db';
import { NoKeyError, parseTuningRequest } from '$lib/server/claude';
import { getPreferences, savePreferences, STARTERS, type Preferences } from '$lib/server/preferences';

const LONGEST_MESSAGE = 500;

/** Chats Pip can remember, so "that was too much" makes sense */
const REMEMBERED = 5;

/** GET /api/tune: the last few things he asked for, newest first */
export const GET: RequestHandler = async () => {
	const chats = await prisma.tuningLog.findMany({
		orderBy: { createdAt: 'desc' },
		take: 10,
		select: { id: true, input: true, response: true, createdAt: true }
	});
	return json({ chats });
};

/** Lay changed weights over the old ones. A topic keeps the spelling it already had. */
function change(old: Record<string, number>, changes: Record<string, number>): Record<string, number> {
	const next = { ...old };
	for (const [name, weight] of Object.entries(changes)) {
		const known = Object.keys(next).find((other) => other.toLowerCase() === name.toLowerCase());
		next[known ?? name] = weight;
	}
	return next;
}

/**
 * POST /api/tune { message }
 * Works out what he wants, remembers it, and answers as Pip.
 * This doesn't pick today's stories again: POST /api/batch?retune=true does.
 */
export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json().catch(() => null);
	const message = typeof body?.message === 'string' ? body.message.trim() : '';
	if (!message) return json({ error: 'You didn’t say nothin’, gov’nor!' }, { status: 400 });
	if (message.length > LONGEST_MESSAGE) {
		return json({ error: 'That’s a lot to remember, gov’nor! Can ya say it shorter?' }, { status: 400 });
	}

	try {
		const prefs = await getPreferences();
		const [sources, recent] = await Promise.all([
			prisma.source.findMany({
				where: { enabled: true },
				select: { id: true, name: true, category: true },
				orderBy: { name: 'asc' }
			}),
			prisma.tuningLog.findMany({ orderBy: { createdAt: 'desc' }, take: REMEMBERED })
		]);

		const result = await parseTuningRequest(message, { prefs, sources, recent: recent.reverse() });
		const wanted: Preferences = result.startOver
			? STARTERS
			: {
					interests: change(prefs.interests, result.interests),
					sourceWeights: change(prefs.sourceWeights, result.sourceWeights),
					moodBalance: result.moodBalance ?? prefs.moodBalance,
					preferLongForm: result.preferLongForm ?? prefs.preferLongForm,
					preferVisual: result.preferVisual ?? prefs.preferVisual
				};
		const saved = await savePreferences(wanted);

		const { reply, ...parsed } = result;
		await prisma.tuningLog.create({ data: { input: message, parsed: JSON.stringify(parsed), response: reply } });

		return json({ reply, changed: !same(saved, prefs), preferences: saved });
	} catch (error) {
		console.error('Error tuning:', error);
		if (error instanceof NoKeyError || error instanceof Anthropic.AuthenticationError) {
			return json(
				{ error: 'I can’t think straight without me Claude key, gov’nor. Check ANTHROPIC_API_KEY where Newsboy’s set up.' },
				{ status: 503 }
			);
		}
		return json({ error: 'Blimey, I didn’t catch that, gov’nor. Say it again?' }, { status: 502 });
	}
};

function same(a: Preferences, b: Preferences): boolean {
	const tidy = (prefs: Preferences) =>
		JSON.stringify([
			Object.entries(prefs.interests).sort(([x], [y]) => x.localeCompare(y)),
			Object.entries(prefs.sourceWeights).sort(([x], [y]) => x.localeCompare(y)),
			prefs.moodBalance,
			prefs.preferLongForm,
			prefs.preferVisual
		]);
	return tidy(a) === tidy(b);
}
