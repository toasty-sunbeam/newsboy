import type { Article, SavedPage, Source } from '@prisma/client';

/** Dates arrive from the API as ISO strings. */
type Json<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };

export type FeedArticle = Json<Article> & { source: Json<Source> };
export type Saved = Json<SavedPage>;

export type Briefing = {
	id: string;
	date: string;
	pipSummary: string;
	generatedAt: string;
	featuredArticles: FeedArticle[];
};

export type DripStatus = {
	enabled: boolean;
	totalForToday?: number;
	revealedCount?: number;
	remainingCount?: number;
	currentHour?: number;
	nextRevealHour?: number | null;
	nextRevealCount?: number;
	message?: string;
};
