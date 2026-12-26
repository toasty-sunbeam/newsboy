/**
 * Tidy a web address so the same page always compares equal, whether it came
 * from a feed or was pasted in. Returns null if it isn't a web address.
 */
export function normalizeUrl(input: string): string | null {
	let text = input.trim();
	if (!text) return null;
	// People paste "example.com/page" without the https:// bit
	if (!/^[a-z][a-z0-9+.-]*:/i.test(text) && /^[^\s/]+\.[^\s/]+/.test(text)) text = `https://${text}`;
	try {
		const url = new URL(text);
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
	} catch {
		return null;
	}
}

/** "https://www.example.com/page" → "example.com" */
export function hostOf(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}
