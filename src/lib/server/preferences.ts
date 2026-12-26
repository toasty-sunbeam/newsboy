// What Pip knows about the gov'nor's tastes
import { prisma } from './db';

const ID = 'default';

/** Interests and sources both run from -1 (none at all) through 0 (no opinion) to 1 (can't get enough). */
export interface Preferences {
	interests: Record<string, number>;
	sourceWeights: Record<string, number>; // keyed by source id
	moodBalance: number; // -1 (serious) to 1 (uplifting)
	preferLongForm: boolean;
	preferVisual: boolean;
}

/** Where Pip starts from: the "Initial Topic Interests" in docs/DESIGN.md */
export const STARTERS: Preferences = {
	interests: {
		'technology and tech advances': 0.6,
		'science and discoveries': 0.6,
		'making things (3D printing, DIY, hardware)': 0.6,
		gaming: 0.6,
		'good news': 0.6
	},
	sourceWeights: {},
	moodBalance: 0,
	preferLongForm: false,
	preferVisual: true
};

const clamp = (n: number) => Math.max(-1, Math.min(1, n));

/** Keep only real numbers, in range. A weight of 0 means "no opinion", so it's dropped. */
export function cleanWeights(weights: unknown): Record<string, number> {
	const clean: Record<string, number> = {};
	if (!weights || typeof weights !== 'object' || Array.isArray(weights)) return clean;
	for (const [name, weight] of Object.entries(weights)) {
		const key = name.trim().slice(0, 80);
		if (key && typeof weight === 'number' && Number.isFinite(weight) && weight !== 0) clean[key] = clamp(weight);
	}
	return clean;
}

function readWeights(text: string): Record<string, number> {
	try {
		return cleanWeights(JSON.parse(text));
	} catch {
		return {};
	}
}

const toRow = (prefs: Preferences) => ({
	interests: JSON.stringify(cleanWeights(prefs.interests)),
	sourceWeights: JSON.stringify(cleanWeights(prefs.sourceWeights)),
	moodBalance: clamp(prefs.moodBalance),
	preferLongForm: prefs.preferLongForm,
	preferVisual: prefs.preferVisual
});

export async function savePreferences(prefs: Preferences): Promise<Preferences> {
	const data = toRow(prefs);
	const row = await prisma.userPreferences.upsert({ where: { id: ID }, create: { id: ID, ...data }, update: data });
	return fromRow(row);
}

type Row = { [K in keyof Preferences]: Preferences[K] extends Record<string, number> ? string : Preferences[K] };

const fromRow = (row: Row): Preferences => ({
	interests: readWeights(row.interests),
	sourceWeights: readWeights(row.sourceWeights),
	moodBalance: row.moodBalance,
	preferLongForm: row.preferLongForm,
	preferVisual: row.preferVisual
});

export async function getPreferences(): Promise<Preferences> {
	const row = await prisma.userPreferences.findUnique({ where: { id: ID } });
	return row ? fromRow(row) : savePreferences(STARTERS);
}
