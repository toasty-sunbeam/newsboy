<script lang="ts">
	import PixelImage from './PixelImage.svelte';
	import scene from '$lib/assets/pixel/scene.png';
	import type { FeedArticle } from '$lib/types';
	import { shortDate } from '$lib/time';

	let {
		article,
		saved,
		busy = false,
		ontoggle
	}: { article: FeedArticle; saved: boolean; busy?: boolean; ontoggle: () => void } = $props();

	const TAG_COLOURS = ['#1f6e5c', '#a8432a', '#7d5a9e', '#2d5f86', '#8a4a16'];

	function hash(text: string): number {
		let n = 0;
		for (const char of text) n = (n * 31 + char.charCodeAt(0)) >>> 0;
		return n;
	}

	const comic = $derived(article.contentType === 'webcomic');
	const drawnByPip = $derived(!article.heroImageUrl && !!article.crayonImageUrl);
	const image = $derived(article.heroImageUrl || article.crayonImageUrl);
	const category = $derived(article.source.category === 'Uncategorized' ? '' : article.source.category);
	const detail = $derived(
		article.readingTimeMinutes
			? `${article.readingTimeMinutes}\u00a0min`
			: article.publishedAt
				? shortDate(article.publishedAt).replace(/ /g, '\u00a0')
				: ''
	);
</script>

{#snippet street()}
	<!-- No picture: a stretch of Pip's street, a different bit for each story -->
	<div
		class="street pixelated"
		style:background-image="url({scene})"
		style:background-position="{-(hash(article.id) % 1920)}px bottom"
	></div>
{/snippet}

<article class="px-box reveals-photo">
	<div class="picture" class:comic>
		{#if image && comic}
			<img class="strip" src={image} alt="" loading="lazy" referrerpolicy="no-referrer" />
		{:else if image}
			<PixelImage src={image} sharp={drawnByPip} fallback={street} />
		{:else}
			{@render street()}
		{/if}
		{#if category}
			<span class="tag font-pixel" style:background={TAG_COLOURS[hash(category) % TAG_COLOURS.length]}>{category}</span>
		{/if}
		{#if drawnByPip}
			<span class="tag right font-pixel">Drawn by Pip</span>
		{/if}
	</div>

	<div class="words">
		<h2 class="font-pixel">
			<a href={article.url} target="_blank" rel="noopener noreferrer">{article.title}</a>
		</h2>
		{#if article.excerpt}
			<p class="excerpt">{article.excerpt}</p>
		{/if}
		<div class="foot">
			<span>{[article.source.name, detail].filter(Boolean).join(', ')}</span>
			<button
				type="button"
				class="save"
				class:saved
				title={saved ? 'Remove from saved' : 'Save for later'}
				disabled={busy}
				aria-label="{saved ? 'Remove from saved' : 'Save for later'}: {article.title}"
				onclick={ontoggle}
			>
				<svg width="18" height="20" viewBox="0 0 16 18" aria-hidden="true">
					<path
						d="M2 1.5h12v14.5l-6 -4.5 -6 4.5z"
						fill={saved ? 'currentColor' : 'none'}
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linejoin="round"
					/>
				</svg>
			</button>
		</div>
	</div>
</article>

<style>
	article {
		position: relative;
		margin: 4px;
	}
	.picture {
		position: relative;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-bottom: 4px solid var(--ink);
	}
	/* Comics keep their own shape, up to a point */
	.picture.comic {
		aspect-ratio: auto;
		min-height: 120px;
		max-height: 560px;
		background: #fff;
	}
	.strip {
		width: 100%;
		height: auto;
	}
	.street {
		width: 100%;
		height: 100%;
		background-repeat: repeat-x;
	}
	.tag {
		position: absolute;
		left: 0;
		bottom: 0;
		padding: 4px 12px 5px;
		color: #fff;
		font-size: 22px;
		line-height: 1.2;
	}
	.tag.right {
		left: auto;
		right: 0;
		background: var(--ink);
	}
	.words {
		padding: 14px 16px;
	}
	h2 {
		margin-bottom: 6px;
		font-size: 30px;
		line-height: 1.14;
		overflow-wrap: anywhere;
	}
	/* The whole card opens the story; the Save button sits on top */
	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	article:hover h2 a {
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}
	.excerpt {
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-size: 16px;
		line-height: 1.42;
		color: var(--soft-ink);
		overflow-wrap: anywhere;
	}
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-top: 12px;
		font-size: 14.5px;
		line-height: 1.3;
		font-weight: 700;
		color: var(--faded-ink);
	}
	.save {
		position: relative;
		z-index: 1;
		flex: none;
		display: grid;
		place-items: center;
		/* Easy to hit, without making the row any taller */
		width: 44px;
		height: 44px;
		margin: -12px -12px -12px 0;
		color: var(--faded-ink);
		cursor: pointer;
	}
	.save:hover,
	.save.saved {
		color: var(--red);
	}
	.save:active {
		transform: translateY(2px);
	}
	.save:disabled {
		opacity: 0.6;
		cursor: progress;
	}
</style>
