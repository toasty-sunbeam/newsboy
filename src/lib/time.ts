const HOURS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];

/** 16 → "four o'clock" */
export function oclock(hour: number): string {
	if (hour % 24 === 0) return 'midnight';
	if (hour === 12) return 'noon';
	return `${HOURS[hour % 12]} o’clock`;
}

/** How Pip says hello at this time of day */
export function greeting(now = new Date()): string {
	const hour = now.getHours();
	return hour < 12 ? 'Mornin’' : hour < 18 ? 'Afternoon' : 'Evenin’';
}

/** Whole calendar days between a date and now */
function daysAgo(date: Date, now: Date): number {
	const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
	return Math.round((day(now) - day(date)) / 86_400_000);
}

/** "just now", "today", "yesterday", "Tuesday", "12 Dec", "12 Dec 2025" */
export function whenSaved(iso: string, now = new Date()): string {
	const date = new Date(iso);
	if (now.getTime() - date.getTime() < 60_000) return 'just now';
	const days = daysAgo(date, now);
	if (days <= 0) return 'today';
	if (days === 1) return 'yesterday';
	if (days < 7) return date.toLocaleDateString('en-GB', { weekday: 'long' });
	return shortDate(iso, now);
}

export function shortDate(iso: string, now = new Date()): string {
	const date = new Date(iso);
	const sameYear = date.getFullYear() === now.getFullYear();
	return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}
