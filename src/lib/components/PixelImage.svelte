<script lang="ts">
	// Shows a photo as pixel art. Hovering anything marked `reveals-photo`
	// around it brings back the real picture.
	import type { Snippet } from 'svelte';
	import { pixelPictures } from '$lib/pixelPictures.svelte';

	let {
		src,
		alt = '',
		block = 3,
		sharp = false,
		fallback
	}: {
		src: string;
		alt?: string;
		/** Size of one big pixel, in CSS pixels */
		block?: number;
		/** Never pixelate this one (comics, Pip's drawings) */
		sharp?: boolean;
		/** Shown instead if the picture won't load */
		fallback?: Snippet;
	} = $props();

	let img: HTMLImageElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();
	let width = $state(0);
	let height = $state(0);
	let loaded = $state(false);
	let failed = $state(false);

	const pixelate = $derived(!sharp && pixelPictures.on);

	$effect(() => {
		if (!pixelate || !loaded || !img || !canvas || !width || !height) return;
		const w = Math.max(1, Math.round(width / block));
		const h = Math.max(1, Math.round(height / block));
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		// Crop like object-fit: cover. Drawing small is what makes the pixels;
		// it works on other sites' images because we never read them back.
		const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
		const sw = w / scale;
		const sh = h / scale;
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h);
	});
</script>

{#if failed && fallback}
	{@render fallback()}
{:else}
	<div class="frame" bind:clientWidth={width} bind:clientHeight={height}>
		<img
			bind:this={img}
			{src}
			{alt}
			loading="lazy"
			referrerpolicy="no-referrer"
			class:waiting={!loaded}
			onload={() => (loaded = true)}
			onerror={() => (failed = true)}
		/>
		{#if pixelate}
			<canvas bind:this={canvas} class="pixelated" aria-hidden="true"></canvas>
		{/if}
	</div>
{/if}

<style>
	.frame {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		background: #a2d8e2;
	}
	img,
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.waiting {
		opacity: 0;
	}
	canvas {
		filter: saturate(1.2) contrast(1.08);
		transition: opacity 0.2s steps(4);
	}
	:global(.reveals-photo:hover) canvas,
	:global(.reveals-photo:focus-within) canvas {
		opacity: 0;
	}
</style>
