<script lang="ts">
	import type { Snippet } from 'svelte';
	import PipSays from './PipSays.svelte';
	import type { Briefing } from '$lib/types';

	let { briefing, children }: { briefing: Briefing; children?: Snippet } = $props();

	// Pip opens with a greeting ("Mornin' gov'nor! ..."): that's the big line, the rest is the speech
	const speech = $derived.by(() => {
		const text = briefing.pipSummary.trim().replace(/^["“]+|["”]+$/g, '').trim();
		const match = text.match(/^(.{4,60}?[.!?])\s+([\s\S]+)$/);
		const [heading, rest] = match ? [match[1], match[2]] : ['Here’s me top picks, gov’nor!', text];
		return { heading, paragraphs: rest.split(/\n\s*\n/).filter((p) => p.trim()) };
	});
</script>

<PipSays heading="“{speech.heading}">
	{#each speech.paragraphs as paragraph, i}
		<p>{paragraph}{i === speech.paragraphs.length - 1 ? '”' : ''}</p>
	{/each}
	{#if briefing.featuredArticles.length > 0}
		<ol>
			{#each briefing.featuredArticles as article, i (article.id)}
				<li>
					<span class="number font-pixel" aria-hidden="true">{i + 1}</span>
					<a href={article.url} target="_blank" rel="noopener noreferrer">
						{article.title} <span class="source">{article.source.name}</span>
					</a>
				</li>
			{/each}
		</ol>
	{/if}
	{@render children?.()}
</PipSays>

<style>
	p + p {
		margin-top: 8px;
	}
	ol {
		display: flex;
		flex-direction: column;
		gap: 7px;
		margin-top: 14px;
	}
	li {
		display: flex;
		gap: 12px;
	}
	.number {
		font-size: 26px;
		line-height: 1;
		color: var(--gold);
	}
	a {
		overflow-wrap: anywhere;
	}
	a:hover {
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}
	.source {
		font-size: 15px;
		color: #a9d6e2;
	}
</style>
