<script lang="ts">
	// Pip's satchel: pages saved for later
	import PixelImage from './PixelImage.svelte';
	import type { Saved } from '$lib/types';
	import { whenSaved } from '$lib/time';

	let {
		pages,
		note = '',
		adding = false,
		stuck = false,
		onadd,
		onremove,
		onundo
	}: {
		pages: Saved[];
		/** Pip's latest word on the satchel */
		note?: string;
		adding?: boolean;
		/** The list couldn't be loaded, so don't claim it's empty */
		stuck?: boolean;
		/** Resolves true if the link was saved */
		onadd: (link: string) => Promise<boolean>;
		onremove: (page: Saved) => void;
		/** Set while the last removal can still be put back */
		onundo?: () => void;
	} = $props();

	let link = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!link.trim() || adding) return;
		if (await onadd(link)) link = '';
	}

	/** Let a page known only by its address wrap after a slash, not mid-word */
	const breakable = (title: string) => (/\s/.test(title) ? title : title.replace(/([/._?&=-])/g, '$1\u200b'));

	const meta = (page: Saved) =>
		[
			page.siteName,
			page.readingTimeMinutes ? `${page.readingTimeMinutes}\u00a0min` : '',
			`saved\u00a0${whenSaved(page.savedAt).replace(/ /g, '\u00a0')}`
		]
			.filter(Boolean)
			.join(' · ');
</script>

{#snippet letter(page: Saved)}
	<div class="letter font-pixel" aria-hidden="true">{(page.siteName || page.title).charAt(0).toUpperCase()}</div>
{/snippet}

<aside id="satchel" aria-labelledby="satchel-title">
	<div class="flap">
		<h2 id="satchel-title" class="font-pixel">Pip’s satchel</h2>
		<p>{stuck ? 'Pages saved for later' : `${pages.length} ${pages.length === 1 ? 'page' : 'pages'} saved for later`}</p>
		<div class="buckle" aria-hidden="true"></div>
	</div>

	<form onsubmit={submit}>
		<label class="sr-only" for="satchel-link">Paste a link to save it</label>
		<input
			id="satchel-link"
			class="px-input"
			bind:value={link}
			placeholder="Paste a link to save it"
			inputmode="url"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
		/>
		<button type="submit" class="px-btn" disabled={adding}>{adding ? 'Addin’…' : 'Add'}</button>
	</form>

	<div class="note" role="status">
		{#if note}
			<span>{note}</span>
			{#if onundo}<button type="button" onclick={onundo}>Put it back</button>{/if}
		{/if}
	</div>

	<div class="inside">
		{#if pages.length > 0}
			<ul>
				{#each pages as page (page.id)}
					<li class="reveals-photo">
						<div class="thumb">
							{#if page.imageUrl}
								<PixelImage src={page.imageUrl} block={2}>
									{#snippet fallback()}{@render letter(page)}{/snippet}
								</PixelImage>
							{:else}
								{@render letter(page)}
							{/if}
						</div>
						<div class="words">
							<h3 class="font-pixel">
								<a href={page.url} target="_blank" rel="noopener noreferrer">{breakable(page.title)}</a>
							</h3>
							<p>{meta(page)}</p>
						</div>
						<button type="button" class="remove" aria-label="Remove from saved: {page.title}" onclick={() => onremove(page)}>
							<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
								<path d="M2 2l10 10M12 2l-10 10" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
							</svg>
						</button>
					</li>
				{/each}
			</ul>
		{:else if !stuck}
			<p class="empty">Nothin’ in here yet, gov’nor. Paste a link up there and I’ll carry it for ya.</p>
		{/if}
		<div class="slots" aria-hidden="true" style:--empty={Math.max(1, 4 - pages.length)}></div>
	</div>
</aside>

<style>
	aside {
		display: flex;
		flex-direction: column;
		margin: 4px;
		background: #a55f35;
		box-shadow: var(--edge), var(--drop);
	}
	.flap {
		position: relative;
		flex: none;
		padding: 24px 24px 34px;
		background: #c47a45;
		box-shadow: inset 0 4px 0 #e09a62;
		border-bottom: 4px solid var(--ink);
	}
	h2 {
		font-size: 49px;
		line-height: 1;
		color: var(--paper);
		text-shadow: 0 4px 0 var(--ink);
	}
	.flap p {
		margin-top: 10px;
		font-size: 17px;
		font-weight: 700;
		color: #2b161f;
	}
	.buckle {
		position: absolute;
		left: 50%;
		bottom: -26px;
		width: 44px;
		height: 44px;
		margin-left: -22px;
		background:
			linear-gradient(var(--ink), var(--ink)) 14px 12px / 16px 20px no-repeat,
			var(--gold);
		box-shadow: var(--edge), inset -5px -5px 0 #d99a3a;
	}
	form {
		display: flex;
		flex: none;
		gap: 16px;
		margin: 46px 22px 16px;
	}
	form .px-input {
		flex: 1 1 0;
	}
	.note {
		flex: none;
		padding: 0 22px;
		font-size: 15px;
		line-height: 1.35;
		font-weight: 700;
		color: var(--paper);
		overflow-wrap: anywhere;
	}
	.note:not(:empty) {
		padding-bottom: 6px;
	}
	.note button {
		min-height: 32px;
		margin-left: 4px;
		color: var(--gold);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.inside {
		padding: 6px 22px 22px;
	}
	ul {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	li {
		position: relative;
		display: flex;
		align-items: center;
		gap: 16px;
		min-height: 104px;
		padding: 10px 4px 14px 14px;
		background: #ffe9c4;
		box-shadow: var(--edge), inset 0 -6px 0 #efc996;
	}
	.thumb {
		flex: none;
		width: clamp(66px, calc(15vw - 124px), 92px);
		aspect-ratio: 92 / 72;
		box-shadow: 0 0 0 4px var(--ink);
	}
	.letter {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		background: #2d5168;
		color: var(--gold);
		font-size: 44px;
		line-height: 1;
	}
	.words {
		flex: 1 1 0;
		min-width: 0;
	}
	h3 {
		display: -webkit-box;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-size: 25px;
		line-height: 1.16;
		overflow-wrap: anywhere;
	}
	h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	li:hover h3 a {
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}
	.words p {
		margin-top: 5px;
		font-size: 14px;
		line-height: 1.35;
		font-weight: 700;
		color: var(--faded-ink);
	}
	.remove {
		position: relative;
		z-index: 1;
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		color: #a8322a;
	}
	.remove:hover {
		background: #efc996;
	}
	.empty {
		padding: 4px 0 6px;
		font-size: 17px;
		line-height: 1.4;
		font-weight: 700;
		color: var(--paper);
	}
	/* Empty pockets, so the satchel always looks like it has room */
	.slots {
		height: calc(var(--empty) * 118px - 14px);
		margin-top: 18px;
		background: linear-gradient(#8c4d2a 104px, transparent 104px) 0 0 / 100% 118px;
	}

	/* Beside the stories, the satchel follows you down the page */
	@media (min-width: 980px) {
		aside {
			position: sticky;
			top: 24px;
			max-height: calc(100vh - 56px);
			min-height: 420px;
		}
		.inside {
			overflow-y: auto;
			scrollbar-color: #e09a62 #8c4d2a;
		}
	}
</style>
