<script lang="ts">
	import { onMount } from 'svelte';
	import ArticleCard from '$lib/components/ArticleCard.svelte';
	import BriefingCard from '$lib/components/BriefingCard.svelte';
	import PipSays from '$lib/components/PipSays.svelte';
	import Satchel from '$lib/components/Satchel.svelte';
	import Street from '$lib/components/Street.svelte';
	import TalkToPip from '$lib/components/TalkToPip.svelte';
	import { greeting, oclock } from '$lib/time';
	import type { Briefing, DripStatus, FeedArticle, Saved } from '$lib/types';
	import { normalizeUrl } from '$lib/url';

	let articles: FeedArticle[] = $state([]);
	let briefing = $state<Briefing | null>(null);
	let drip = $state<DripStatus | null>(null);
	let loading = $state(true);
	let error = $state('');

	let saved: Saved[] = $state([]);
	let savedFailed = $state(false);
	let note = $state('');
	let removed = $state<Saved | null>(null);
	let adding = $state(false);
	let busy: string[] = $state([]); // addresses being saved or removed right now

	let storiesWidth = $state(0);
	/** One column on a phone, else two. Each story goes to the shorter one, so they end about level. */
	const columns = $derived.by(() => {
		if (storiesWidth < 500) return [articles];
		const width = storiesWidth / 2 - 24;
		const left: FeedArticle[] = [];
		const right: FeedArticle[] = [];
		let balance = 0; // how much taller the left one is
		for (const article of articles) {
			const height = roughHeight(article, width);
			if (balance <= 0) {
				left.push(article);
				balance += height;
			} else {
				right.push(article);
				balance -= height;
			}
		}
		return [left, right];
	});

	/** About how tall a story's card will be, in pixels */
	function roughHeight(article: FeedArticle, width: number): number {
		const lines = (text: string | null, letter: number) => Math.ceil(((text?.length ?? 0) * letter) / (width - 32));
		return width * 0.5625 + lines(article.title, 12.5) * 34 + Math.min(3, lines(article.excerpt, 7.6)) * 23 + 142;
	}

	const key = (url: string) => normalizeUrl(url) ?? url;
	const savedByUrl = $derived(new Map(saved.map((page) => [page.url, page])));

	const count = (n: number) => `${n} ${n === 1 ? 'story' : 'stories'}`;

	/** "6 stories delivered. 2 more at four o'clock." */
	const delivery = $derived.by(() => {
		const parts = [`${count(articles.length)} delivered.`];
		if (drip?.enabled) {
			if (drip.nextRevealHour != null) parts.push(`${drip.nextRevealCount} more at ${oclock(drip.nextRevealHour)}.`);
			else if (drip.remainingCount === 0) parts.push('That’s the lot for today.');
		}
		return parts.join(' ');
	});

	const comeBack = $derived(
		drip?.enabled
			? drip.nextRevealHour != null
				? `I’ll be back with more at ${oclock(drip.nextRevealHour)}.`
				: 'I’ll be back with fresh news tomorrow.'
			: 'Check back soon for more!'
	);

	onMount(async () => {
		await Promise.all([loadFeed(), loadBriefing(), loadSaved()]);
		loading = false;
	});

	/** Pages can be sent in from other apps, so look again when you come back to this tab. */
	async function refreshSaved() {
		if (document.visibilityState !== 'visible' || loading || adding || busy.length > 0) return;
		const before = saved;
		try {
			const response = await fetch('/api/saved');
			if (!response.ok) return;
			const latest = (await response.json()).saved;
			// Something was saved or removed here while we were asking: keep that
			if (saved !== before || adding || busy.length > 0) return;
			saved = latest;
			if (savedFailed) {
				savedFailed = false;
				note = '';
			}
		} catch {
			/* offline, or logged out: keep what we've got */
		}
	}

	async function getFeed() {
		// ?test=caughtup shows the whole day at once
		const test = new URLSearchParams(window.location.search).get('test');
		const response = await fetch(test ? `/api/feed?test=${encodeURIComponent(test)}` : '/api/feed');
		const data = await response.json();
		if (!response.ok) throw new Error(data.error);
		articles = data.articles;
		drip = data.drip ?? null;
	}

	async function loadFeed() {
		try {
			await getFeed();
		} catch (err) {
			console.error('Error loading feed:', err);
			error = 'I couldn’t get hold of the news.';
		}
	}

	/** Pip has picked again: show the new paper, and count what wasn't on the page before */
	async function showNewPicks(): Promise<number> {
		const before = new Set(articles.map((article) => article.id));
		await Promise.all([getFeed(), loadBriefing()]);
		return articles.filter((article) => !before.has(article.id)).length;
	}

	async function loadBriefing() {
		try {
			const response = await fetch('/api/briefing');
			if (response.ok) briefing = (await response.json()).briefing;
		} catch (err) {
			console.error('Failed to load briefing:', err);
		}
	}

	async function loadSaved() {
		try {
			const response = await fetch('/api/saved');
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			saved = (await response.json()).saved;
		} catch (err) {
			console.error('Failed to load saved pages:', err);
			savedFailed = true;
			note = 'Me satchel’s stuck, gov’nor. Try refreshin’ the page.';
		}
	}

	/** Save a page and show it in the satchel, newest first. */
	async function save(details: { url: string } & Partial<Omit<Saved, 'id' | 'url'>>) {
		const response = await fetch('/api/saved', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(details)
		});
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const { page, alreadySaved } = (await response.json()) as { page: Saved; alreadySaved?: boolean };
		saved = [page, ...saved.filter((other) => other.id !== page.id)].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
		return { alreadySaved: !!alreadySaved };
	}

	async function remove(page: Saved) {
		if (busy.includes(page.url)) return;
		busy.push(page.url);
		note = '';
		removed = null;
		try {
			const response = await fetch(`/api/saved/${page.id}`, { method: 'DELETE' });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			saved = saved.filter((other) => other.id !== page.id);
			removed = page;
			note = `Took out “${page.title.length > 60 ? `${page.title.slice(0, 57).trimEnd()}…` : page.title}”.`;
		} catch (err) {
			console.error('Failed to remove saved page:', err);
			note = 'Couldn’t get that one out, gov’nor. Give it another go?';
		} finally {
			busy = busy.filter((url) => url !== page.url);
		}
	}

	async function undo() {
		if (!removed) return;
		const { id: _, ...page } = removed;
		removed = null;
		note = '';
		try {
			await save(page);
		} catch (err) {
			console.error('Failed to put page back:', err);
			note = 'Dropped it, gov’nor! Couldn’t put that one back.';
		}
	}

	async function toggle(article: FeedArticle) {
		const url = key(article.url);
		const page = savedByUrl.get(url);
		if (page) return remove(page);
		if (busy.includes(url)) return;
		busy.push(url);
		note = '';
		removed = null;
		try {
			await save({
				url,
				title: article.title,
				siteName: article.source.name,
				imageUrl: article.heroImageUrl || article.crayonImageUrl,
				readingTimeMinutes: article.readingTimeMinutes
			});
		} catch (err) {
			console.error('Failed to save article:', err);
			note = 'Couldn’t stow that one, gov’nor. Give it another go?';
		} finally {
			busy = busy.filter((other) => other !== url);
		}
	}

	async function addLink(link: string): Promise<boolean> {
		removed = null;
		const url = normalizeUrl(link);
		if (!url) {
			note = 'That don’t look like a web address to me, gov’nor.';
			return false;
		}
		adding = true;
		note = '';
		try {
			const { alreadySaved } = await save({ url });
			if (alreadySaved) note = 'Already got that one, gov’nor!';
			return true;
		} catch (err) {
			console.error('Failed to save link:', err);
			note = 'Couldn’t stow that one, gov’nor. Give it another go?';
			return false;
		} finally {
			adding = false;
		}
	}
</script>

<svelte:document onvisibilitychange={refreshSaved} />

<Street title="Newsboy">
	{#if !loading}
		<a href="#satchel" class="px-btn plain to-satchel">Satchel{savedFailed ? '' : ` (${saved.length})`}</a>
	{/if}
	<a href="/settings" class="px-btn plain">Settings</a>
</Street>

<main>
	<section class="stories" aria-label="Today’s stories" bind:clientWidth={storiesWidth}>
		{#if loading}
			<PipSays heading="“Hang on, gov’nor!">
				<p>I’m fetchin’ the news for ya…”</p>
			</PipSays>
		{:else if error}
			<PipSays heading="“Blimey, gov’nor!">
				<p>{error} Try refreshin’ the page, or have a look at <a class="link" href="/settings">yer settings</a>.”</p>
			</PipSays>
		{:else if articles.length === 0}
			<PipSays heading="“Blimey, gov’nor! I ain’t got no news yet!”">
				<ol class="steps">
					<li>Go to <a class="link" href="/settings">Settings</a> and add some feeds.</li>
					<li>Press “Fetch new articles” there.</li>
					<li>Come back here and I’ll have yer paper ready.</li>
				</ol>
				{#if drip?.enabled && drip.nextRevealHour != null}
					<p class="delivery">First stories at {oclock(drip.nextRevealHour)}.</p>
				{/if}
			</PipSays>
		{:else}
			{#if briefing}
				<BriefingCard {briefing}>
					<p class="delivery">{delivery}</p>
					<TalkToPip onrepicked={showNewPicks} />
				</BriefingCard>
			{:else}
				<PipSays heading="“{greeting()} gov’nor! Here’s yer paper.”">
					<p class="delivery">{delivery}</p>
					<TalkToPip onrepicked={showNewPicks} />
				</PipSays>
			{/if}

			<div class="columns">
				{#each columns as column, i (i)}
					<div class="column">
						{#each column as article (article.id)}
							<ArticleCard
								{article}
								saved={savedByUrl.has(key(article.url))}
								busy={busy.includes(key(article.url))}
								ontoggle={() => toggle(article)}
							/>
						{/each}
					</div>
				{/each}
			</div>
		{/if}
	</section>

	{#if !loading}
		<Satchel pages={saved} {note} {adding} stuck={savedFailed} onadd={addLink} onremove={remove} onundo={removed ? undo : undefined} />
	{/if}
</main>

{#if !loading && !error && articles.length > 0}
	<footer>
		<p class="font-pixel">“That’s all for now, gov’nor! Have yourself a rest.”</p>
		<p class="back">{comeBack}</p>
	</footer>
{/if}

<style>
	main {
		display: grid;
		gap: 44px 40px;
		align-items: start;
		max-width: 1360px;
		margin: 0 auto;
		padding: 36px 40px 64px;
	}
	.stories {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 36px;
	}
	.columns {
		display: flex;
		gap: 26px;
	}
	.column {
		flex: 1 1 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 32px;
	}
	.delivery {
		margin-top: 12px;
		font-size: 16px;
		color: #cfe6ea;
	}
	.link {
		color: var(--gold);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.steps {
		padding-left: 1.3em;
		list-style: decimal;
	}
	footer {
		padding: 38px 24px 44px;
		background: var(--ink);
		color: var(--gold);
		text-align: center;
		font-size: 42px;
		line-height: 1.2;
	}
	.back {
		margin-top: 10px;
		font-size: 17px;
		font-weight: 600;
		color: var(--paper);
	}
	@media (min-width: 980px) {
		main {
			grid-template-columns: minmax(0, 1fr) clamp(368px, 33vw, 448px);
		}
		:global(.to-satchel) {
			display: none;
		}
	}
	@media (max-width: 640px) {
		main {
			padding: 28px 16px 48px;
		}
	}
</style>
