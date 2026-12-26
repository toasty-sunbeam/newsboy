import { normalizeUrl } from './url';

/** What another app sent us, dug out of the address of /save */
export type Shared = {
	url: string;
	/** Only used if the page itself can't be looked up */
	titleHint?: string;
	imageHint?: string;
};

/** First web address in a bit of text, without the full stop or bracket after it */
function findLink(text: string): string | null {
	const found = text.match(/https?:\/\/[^\s<>"“”]+/i)?.[0];
	if (!found) return null;
	let link = found.replace(/[.,;:!?'’*]+$/, '');
	// Keep a closing bracket only if it was opened inside: /wiki/Pip_(dog)
	while (/[)\]]$/.test(link)) {
		const [open, close] = link.endsWith(')') ? ['(', ')'] : ['[', ']'];
		if (link.split(open).length >= link.split(close).length) break;
		link = link.slice(0, -1).replace(/[.,;:!?'’*]+$/, '');
	}
	return link;
}

/**
 * Read a shared link from /save?url=…&title=…&text=…&image=…
 * Android puts the link in `text` (or even `title`), often with words around it.
 * FreshRSS's "Shaarli" sharing calls it `post`.
 */
export function readShared(params: URLSearchParams): Shared | null {
	const get = (name: string) => params.get(name)?.trim() ?? '';
	const title = get('title');
	const text = get('text');

	const link = get('url') || get('post') || findLink(text) || findLink(title) || (/\s/.test(text) ? '' : text);
	const url = normalizeUrl(link);
	if (!url) return null;

	const words = [title, text].map((part) => {
		const inside = findLink(part);
		return (inside ? part.replace(inside, '') : part).replace(/\s+/g, ' ').trim();
	});
	return {
		url,
		titleHint: words.find((part) => part && normalizeUrl(part) !== url) || undefined,
		imageHint: get('image') || undefined
	};
}

/** A bookmark that sends the page you're looking at to Pip in a small window */
export function bookmarklet(origin: string): string {
	const code = `(()=>{const q='${origin}/save?'+new URLSearchParams({close:'1',url:location.href,title:document.title,image:document.querySelector('meta[property="og:image"]')?.content||''});window.open(q,'pip','width=620,height=460')||(location.href=q)})()`;
	return `javascript:${encodeURIComponent(code)}`;
}
