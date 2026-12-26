// How much the gov'nor would want each story.
// Claude judges what the stories are about; if it can't be reached, Pip falls back to matching words.

import type { Article, Source } from '@prisma/client';
import { rateStories } from './claude';
import type { Preferences } from './preferences';

export type Candidate = Pick<Article, 'id' | 'title' | 'excerpt' | 'sourceId' | 'publishedAt' | 'fetchedAt' | 'heroImageUrl'> & {
	source: Pick<Source, 'name' | 'category'>;
};

export type JudgedBy = 'claude' | 'words' | 'nothing';

/** Score for a story he's asked not to see at all */
export const LEFT_OUT = -1;

/** At or below this, "less of it" has become "none of it" */
const NONE_AT_ALL = -0.95;

/** Stories sent to Claude in one go */
const BATCH_SIZE = 50;

/**
 * Score stories against his tastes: higher is better, LEFT_OUT means keep it out of the paper.
 * What it's about counts most, then the source he got it from, then how fresh it is.
 */
export async function scoreStories(
	stories: Candidate[],
	prefs: Preferences
): Promise<{ scores: Map<string, number>; judgedBy: JudgedBy }> {
	const { fits, judgedBy } = await judge(stories, prefs);
	const scores = new Map<string, number>();
	for (const story of stories) {
		const fit = fits.get(story.id) ?? 0.5;
		const source = prefs.sourceWeights[story.sourceId] ?? 0;
		if (fit <= 0 || source <= NONE_AT_ALL) {
			scores.set(story.id, LEFT_OUT);
			continue;
		}
		const picture = prefs.preferVisual && story.heroImageUrl ? 0.05 : 0;
		const score = fit + 0.3 * source + 0.25 * freshness(story.publishedAt ?? story.fetchedAt) + picture;
		scores.set(story.id, Math.max(0, score));
	}
	return { scores, judgedBy };
}

/** How well each story suits him, from 0 (keep it out) through 0.5 (no opinion) to 1 */
async function judge(stories: Candidate[], prefs: Preferences): Promise<{ fits: Map<string, number>; judgedBy: JudgedBy }> {
	const fits = new Map<string, number>();
	const hasTastes = Object.keys(prefs.interests).length > 0 || prefs.moodBalance !== 0 || prefs.preferLongForm;
	if (!hasTastes || stories.length === 0) return { fits, judgedBy: 'nothing' };

	// Only a flat "none of that" can keep a story out. "Less of it" just moves it down.
	const lowest = Object.values(prefs.interests).some((weight) => weight <= NONE_AT_ALL) ? 0 : 0.1;

	const batches: Candidate[][] = [];
	for (let i = 0; i < stories.length; i += BATCH_SIZE) batches.push(stories.slice(i, i + BATCH_SIZE));

	let failed = 0;
	await Promise.all(
		batches.map(async (batch) => {
			let ratings: Map<number, number>;
			try {
				ratings = await rateStories(batch, prefs);
			} catch (error) {
				failed++;
				console.error('Claude couldn’t rate some stories, matching words instead:', error instanceof Error ? error.message : error);
				ratings = new Map();
			}
			batch.forEach((story, i) => {
				const rating = ratings.get(i);
				const fit = rating === undefined ? matchWords(story, prefs.interests) : rating / 10;
				fits.set(story.id, Math.max(lowest, Math.min(1, fit)));
			});
		})
	);
	return { fits, judgedBy: failed === batches.length ? 'words' : 'claude' };
}

/** The rough and ready way: is every word of a topic in the story? Something he dislikes wins over something he likes. */
export function matchWords(story: Candidate, interests: Record<string, number>): number {
	const text = `${story.title} ${story.excerpt ?? ''} ${story.source.category}`.toLowerCase();
	let best = 0;
	let worst = 0;
	for (const [topic, weight] of Object.entries(interests)) {
		const words = topic.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
		if (words.length === 0 || !words.every((word) => text.includes(word))) continue;
		best = Math.max(best, weight);
		worst = Math.min(worst, weight);
	}
	return 0.5 + (worst < 0 ? worst : best) / 2;
}

/** 1 for a story out this minute, about half that after a day */
function freshness(date: Date): number {
	const hours = Math.max(0, (Date.now() - date.getTime()) / 3_600_000);
	return Math.exp(-0.03 * hours);
}
