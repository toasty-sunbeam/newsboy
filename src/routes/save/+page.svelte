<script lang="ts">
	// Where other apps send links: /save?url=… puts the page in Pip's satchel.
	// The saving happens in the browser, not on the server, so something that
	// merely fetches this address (a link preview, say) never saves anything.
	import { onMount } from 'svelte';
	import { goto, replaceState } from '$app/navigation';
	import PipSays from '$lib/components/PipSays.svelte';
	import PixelImage from '$lib/components/PixelImage.svelte';
	import { readShared, type Shared } from '$lib/share';
	import type { Saved } from '$lib/types';

	let stage: 'working' | 'saved' | 'already' | 'removed' | 'nolink' | 'failed' = $state('working');
	let shared: Shared | null = null;
	let page = $state<Saved | null>(null);
	let removing = $state(false);
	let removeFailed = $state(false);
	let closing: ReturnType<typeof setTimeout> | undefined;
	let closeWhenDone = false;

	const HEADINGS = {
		working: '“Hang on, gov’nor!',
		saved: '“Got it, gov’nor!',
		already: '“Already got that one, gov’nor!”',
		removed: '“Right you are, gov’nor!',
		nolink: '“Blimey, gov’nor!',
		failed: '“Dropped it, gov’nor!'
	};

	onMount(() => {
		const params = new URLSearchParams(window.location.search);
		if ([...params].length === 0) {
			goto('/', { replaceState: true });
			return;
		}
		closeWhenDone = params.has('close');
		shared = readShared(params);
		if (shared) save();
		else stage = 'nolink';
		return () => clearTimeout(closing);
	});

	async function save() {
		stage = 'working';
		try {
			const response = await fetch('/api/saved', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(shared)
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const result = (await response.json()) as { page: Saved; alreadySaved?: boolean };
			page = result.page;
			stage = result.alreadySaved ? 'already' : 'saved';
			// Forget the link, so a phone reopening this screen later can't save it again
			replaceState('/save', {});
			if (closeWhenDone) closing = setTimeout(() => window.close(), 2500);
		} catch (err) {
			console.error('Failed to save shared page:', err);
			stage = 'failed';
		}
	}

	async function remove() {
		if (!page || removing) return;
		clearTimeout(closing);
		removing = true;
		removeFailed = false;
		try {
			const response = await fetch(`/api/saved/${page.id}`, { method: 'DELETE' });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			stage = 'removed';
			if (closeWhenDone) closing = setTimeout(() => window.close(), 1500);
		} catch (err) {
			console.error('Failed to remove saved page:', err);
			removeFailed = true;
		} finally {
			removing = false;
		}
	}
</script>

<svelte:head><title>Send to Pip · Newsboy</title></svelte:head>

<!-- Moving onto the window means you're still using it, so don't shut it -->
<main onpointerenter={() => clearTimeout(closing)} onfocusin={() => clearTimeout(closing)}>
	<div role="status">
		<PipSays heading={HEADINGS[stage]}>
			{#if stage === 'working'}
				<p>I’m stowin’ it in me satchel…”</p>
			{:else if stage === 'saved'}
				<p>It’s safe in me satchel for later.”</p>
			{:else if stage === 'removed'}
				<p>I’ve took it back out.”</p>
			{:else if stage === 'nolink'}
				<p>There weren’t no web link in what ya sent me. Open the page itself and share it from there.”</p>
			{:else if stage === 'failed'}
				<p>I couldn’t stow that one. Give it another go?”</p>
			{/if}
		</PipSays>
	</div>

	{#if page && (stage === 'saved' || stage === 'already')}
		<div class="px-box page reveals-photo">
			{#if page.imageUrl}
				<div class="thumb"><PixelImage src={page.imageUrl} block={2} /></div>
			{/if}
			<div class="words">
				<h2 class="font-pixel">{page.title}</h2>
				<p>{page.siteName}</p>
			</div>
		</div>
	{/if}

	{#if stage !== 'working'}
		<div class="row">
			{#if stage === 'failed'}
				<button type="button" class="px-btn" onclick={save}>Try again</button>
			{/if}
			<a href="/" class="px-btn plain">Open Newsboy</a>
			{#if stage === 'saved'}
				<button type="button" class="px-btn plain" disabled={removing} onclick={remove}>Take it out</button>
			{/if}
		</div>
		{#if removeFailed}
			<p class="trouble" role="alert">Couldn’t get that one out, gov’nor. Give it another go?</p>
		{/if}
	{/if}
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: 22px;
		max-width: 640px;
		min-height: 100vh;
		margin: 0 auto;
		padding: 20px 16px 32px;
	}
	.page {
		display: flex;
		align-items: center;
		gap: 18px;
		margin: 0 4px 8px;
		padding: 14px;
	}
	.thumb {
		flex: none;
		width: 92px;
		height: 72px;
		margin: 4px;
		box-shadow: 0 0 0 4px var(--ink);
	}
	.words {
		min-width: 0;
	}
	h2 {
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-size: 26px;
		line-height: 1.14;
		overflow-wrap: anywhere;
	}
	.words p {
		margin-top: 4px;
		font-size: 14.5px;
		font-weight: 700;
		color: var(--faded-ink);
		overflow-wrap: anywhere;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		padding: 4px;
	}
	.trouble {
		padding: 0 4px;
		font-weight: 700;
	}
</style>
