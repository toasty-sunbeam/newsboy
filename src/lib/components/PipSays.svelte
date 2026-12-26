<script lang="ts">
	// Pip's dialogue box: his face, a line in big letters, and whatever else he's got to say
	import type { Snippet } from 'svelte';
	import face from '$lib/assets/pixel/face.png';

	let { heading, children }: { heading: string; children?: Snippet } = $props();
</script>

<div class="box">
	<div class="face"><img class="pixelated" src={face} alt="" width="112" height="112" /></div>
	<div class="words">
		<h2 class="font-pixel">{heading}</h2>
		{@render children?.()}
	</div>
</div>

<style>
	.box {
		display: flex;
		flex-wrap: wrap;
		gap: 20px;
		margin: 4px;
		padding: 20px;
		background: #2d5168;
		color: var(--paper);
		box-shadow: var(--edge), inset 0 0 0 4px #7cc7df;
	}
	.face {
		flex: none;
		align-self: flex-start;
		margin: 8px;
		background: #a2d8e2;
		box-shadow: 0 -4px 0 var(--paper), 0 4px 0 var(--paper), -4px 0 0 var(--paper), 4px 0 0 var(--paper);
	}
	.words {
		flex: 1 1 340px;
		min-width: 0;
		font-size: 17.5px;
		line-height: 1.42;
		font-weight: 600;
	}
	h2 {
		margin: 2px 0 8px;
		font-size: 35px;
		line-height: 1.12;
		color: var(--gold);
	}
</style>
