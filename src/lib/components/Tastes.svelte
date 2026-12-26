<script lang="ts">
	// What Pip has learned about your tastes, with a way to make him forget
	import { onMount } from 'svelte';
	import { shortDate } from '$lib/time';
	import { repick } from '$lib/tuning';

	type Tastes = {
		interests: Record<string, number>;
		sourceWeights: Record<string, number>;
		moodBalance: number;
		preferLongForm: boolean;
		preferVisual: boolean;
	};
	type Chat = { id: string; input: string; response: string; createdAt: string };
	type Chip = { label: string; weight: number; without: () => Partial<Tastes> };

	let { sources }: { sources: { id: string; name: string }[] } = $props();

	let tastes = $state<Tastes | null>(null);
	let chats: Chat[] = $state([]);
	let status = $state('');
	let busy = $state(false);

	function without(weights: Record<string, number>, key: string) {
		const { [key]: _, ...rest } = weights;
		return rest;
	}

	const chips = $derived.by(() => {
		if (!tastes) return [];
		const { interests, sourceWeights, moodBalance, preferLongForm, preferVisual } = tastes;
		const all: Chip[] = Object.entries(interests).map(([topic, weight]) => ({
			label: topic,
			weight,
			without: () => ({ interests: without(interests, topic) })
		}));
		for (const [id, weight] of Object.entries(sourceWeights)) {
			const name = sources.find((source) => source.id === id)?.name;
			if (name) all.push({ label: `from ${name}`, weight, without: () => ({ sourceWeights: without(sourceWeights, id) }) });
		}
		if (moodBalance)
			all.push({
				label: moodBalance > 0 ? 'cheerful stories' : 'serious stories',
				weight: Math.abs(moodBalance),
				without: () => ({ moodBalance: 0 })
			});
		if (preferLongForm) all.push({ label: 'long reads', weight: 0.5, without: () => ({ preferLongForm: false }) });
		if (preferVisual) all.push({ label: 'stories with pictures', weight: 0.2, without: () => ({ preferVisual: false }) });
		return all.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
	});

	const groups = $derived(
		[
			{ name: 'More of', chips: chips.filter((chip) => chip.weight > 0) },
			{ name: 'Less of', chips: chips.filter((chip) => chip.weight < 0 && chip.weight > -0.95) },
			{ name: 'None of', chips: chips.filter((chip) => chip.weight <= -0.95) }
		].filter((group) => group.chips.length > 0)
	);

	onMount(async () => {
		try {
			const [known, talked] = await Promise.all([fetch('/api/preferences'), fetch('/api/tune')]);
			if (!known.ok || !talked.ok) throw new Error(`HTTP ${known.status}, ${talked.status}`);
			tastes = await known.json();
			chats = (await talked.json()).chats;
		} catch (err) {
			console.error('Failed to load tastes:', err);
			status = 'Me memory’s gone blank, gov’nor. Try refreshin’ the page.';
		}
	});

	async function change(request: RequestInit) {
		busy = true;
		status = 'Goin’ through today’s stories again…';
		try {
			const response = await fetch('/api/preferences', request);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			tastes = await response.json();
		} catch (err) {
			console.error('Failed to change tastes:', err);
			status = 'Couldn’t change that, gov’nor. Give it another go?';
			busy = false;
			return;
		}
		try {
			await repick();
			status = 'Done! Today’s paper’s been picked again to suit.';
		} catch (err) {
			console.error('Failed to pick stories again:', err);
			status = 'Forgotten! I couldn’t swap today’s stories, but tomorrow’s will be right.';
		} finally {
			busy = false;
		}
	}

	const forget = (chip: Chip) =>
		change({
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(chip.without())
		});

	function startOver() {
		if (confirm('Forget everything you’ve told Pip, and go back to what he started with?')) change({ method: 'DELETE' });
	}
</script>

<section class="px-box" id="tastes">
	<h2 class="font-pixel">What Pip knows about ya</h2>
	<p>Tell him what you fancy on the front page, in your own words. This is what he’s got so far.</p>

	{#each groups as group (group.name)}
		<h3>{group.name}</h3>
		<ul class="chips">
			{#each group.chips as chip (chip.label)}
				<li>
					{chip.label}
					<button type="button" aria-label="Forget {chip.label}" disabled={busy} onclick={() => forget(chip)}>
						<svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
							<path d="M2 2l10 10M12 2l-10 10" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
						</svg>
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		{#if tastes}<p class="blank">Nothin’ at all! I’m just pickin’ the newest.</p>{/if}
	{/each}

	<p class="status" role="status">{status}</p>

	{#if tastes}
		<div class="over">
			<button type="button" class="px-btn plain" disabled={busy} onclick={startOver}>Start over</button>
		</div>
	{/if}

	{#if chats.length > 0}
		<details>
			<summary>What ya’ve told him lately</summary>
			<ul class="chats">
				{#each chats as chat (chat.id)}
					<li>
						<p class="said">“{chat.input}” <span>{shortDate(chat.createdAt)}</span></p>
						<p>{chat.response}</p>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	section {
		padding: 20px 24px 24px;
	}
	h2 {
		margin-bottom: 14px;
		font-size: 36px;
		line-height: 1.1;
	}
	h3 {
		margin: 18px 0 10px;
		font-size: 18px;
		font-weight: 800;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 14px;
		padding: 3px;
	}
	.chips li {
		display: flex;
		align-items: center;
		min-width: 0;
		padding-left: 12px;
		background: #ffe7ae;
		box-shadow: 0 -3px 0 var(--ink), 0 3px 0 var(--ink), -3px 0 0 var(--ink), 3px 0 0 var(--ink);
		font-size: 16px;
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.chips button {
		display: grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 40px;
		cursor: pointer;
	}
	.chips button:hover:not(:disabled) {
		color: var(--red);
	}
	.chips button:disabled {
		opacity: 0.4;
		cursor: progress;
	}
	.blank {
		margin-top: 14px;
		font-weight: 700;
	}
	.status:not(:empty) {
		margin-top: 16px;
		font-weight: 700;
	}
	.over {
		margin-top: 20px;
		padding: 4px;
	}
	details {
		margin-top: 18px;
	}
	summary {
		padding: 8px 0;
		font-weight: 700;
		cursor: pointer;
	}
	.chats li {
		padding: 12px 0;
		border-top: 4px dotted #e2c79a;
		font-size: 15.5px;
		overflow-wrap: anywhere;
	}
	.said {
		font-weight: 800;
	}
	.said span {
		margin-left: 6px;
		font-weight: 600;
		color: var(--soft-ink);
	}
	@media (max-width: 640px) {
		section {
			padding: 18px 16px 20px;
		}
	}
</style>
