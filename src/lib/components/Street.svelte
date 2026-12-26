<script lang="ts">
	// The pixel street along the top of the page, with Pip waving a paper
	import type { Snippet } from 'svelte';
	import scene from '$lib/assets/pixel/scene.png';
	import pip from '$lib/assets/pixel/pip.png';

	let { title, small = false, children }: { title: string; small?: boolean; children?: Snippet } = $props();
</script>

<header class="pixelated" class:small style:background-image="url({scene})">
	<div class="top">
		<h1>{title}</h1>
		<nav>{@render children?.()}</nav>
	</div>
	<div class="pip pixelated" role="img" aria-label="Pip, waving a newspaper" style:background-image="url({pip})"></div>
</header>

<style>
	header {
		position: relative;
		height: 448px;
		border-bottom: 4px solid var(--ink);
		background: #5fb7d9 repeat-x center bottom;
	}
	.small {
		height: 300px;
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 20px;
		max-width: 1360px;
		margin: 0 auto;
		padding: 26px 40px 0;
	}
	h1 {
		font: 700 clamp(42px, 8.5vw, 116px) / 0.9 'Pixelify Sans', ui-monospace, monospace;
		color: var(--paper);
		text-shadow: 4px 0 0 var(--ink), -4px 0 0 var(--ink), 0 4px 0 var(--ink), 0 -4px 0 var(--ink),
			4px 4px 0 var(--ink), -4px 4px 0 var(--ink), 0 12px 0 #e8503f;
	}
	.small h1 {
		font-size: clamp(38px, 6vw, 72px);
	}
	nav {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 16px;
		margin: 4px;
	}
	.pip {
		position: absolute;
		left: max(3vw, calc(50% - 640px));
		bottom: 8px;
		width: 240px;
		height: 250px;
		background-size: 480px 250px;
		animation: wave 1.1s steps(2) infinite;
	}
	.small .pip {
		width: 144px;
		height: 150px;
		background-size: 288px 150px;
		animation-name: wave-small;
	}
	@keyframes wave {
		to {
			background-position: -480px 0;
		}
	}
	@keyframes wave-small {
		to {
			background-position: -288px 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pip {
			animation: none;
		}
	}
	@media (max-width: 640px) {
		.top {
			padding: 22px 16px 0;
		}
		nav {
			flex-direction: column;
			align-items: flex-end;
		}
	}
</style>
