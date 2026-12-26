// What Pip knows about your tastes
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cleanWeights, getPreferences, savePreferences, STARTERS } from '$lib/server/preferences';

export const GET: RequestHandler = async () => json(await getPreferences());

/** PUT any of the preferences to change them. Send the whole of interests or sourceWeights, not just what's different. */
export const PUT: RequestHandler = async ({ request }) => {
	const updates = await request.json().catch(() => null);
	if (!updates || typeof updates !== 'object') return json({ error: 'Send some preferences' }, { status: 400 });

	const prefs = await getPreferences();
	if (updates.interests !== undefined) prefs.interests = cleanWeights(updates.interests);
	if (updates.sourceWeights !== undefined) prefs.sourceWeights = cleanWeights(updates.sourceWeights);
	if (Number.isFinite(updates.moodBalance)) prefs.moodBalance = updates.moodBalance;
	if (typeof updates.preferLongForm === 'boolean') prefs.preferLongForm = updates.preferLongForm;
	if (typeof updates.preferVisual === 'boolean') prefs.preferVisual = updates.preferVisual;
	return json(await savePreferences(prefs));
};

/** Forget the lot and go back to what Pip started with */
export const DELETE: RequestHandler = async () => json(await savePreferences(STARTERS));
