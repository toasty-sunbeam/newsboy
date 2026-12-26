<script lang="ts">
	import { onMount } from 'svelte';
	import Street from '$lib/components/Street.svelte';
	import Tastes from '$lib/components/Tastes.svelte';
	import { pixelPictures } from '$lib/pixelPictures.svelte';
	import { bookmarklet } from '$lib/share';

	interface Source {
		id: string;
		name: string;
		feedUrl: string;
		siteUrl: string | null;
		category: string;
		contentType: string;
		enabled: boolean;
		lastFetchedAt: string | null;
		lastError: string | null;
		lastItemCount: number | null;
	}

	interface CategoryGroup {
		name: string;
		feeds: Source[];
		newFeedsText: string;
		isAdding: boolean;
	}

	let categories: CategoryGroup[] = $state([]);
	let newCategoryName = $state('');
	let loading = $state(true);
	let message = $state('');
	let messageType: 'success' | 'error' = $state('success');
	let isRegenerating = $state(false);
	let isFetchingFeeds = $state(false);
	let isGeneratingCrayons = $state(false);

	const DEFAULT_CATEGORIES = ['News', 'Webcomics', 'Science', 'Tech', 'Other'];

	let origin = $state('');
	let sendNote = $state('');

	async function copyAddress() {
		try {
			await navigator.clipboard.writeText(`${origin}/save`);
			sendNote = 'Copied!';
		} catch {
			sendNote = 'Couldn’t copy it, gov’nor. Select it and copy it yourself.';
		}
	}

	onMount(async () => {
		origin = window.location.origin;
		await loadSources();
	});

	async function loadSources() {
		try {
			loading = true;
			const response = await fetch('/api/sources');
			const data = await response.json();
			const sources: Source[] = data.sources;

			// Group sources by category
			const categoryMap = new Map<string, Source[]>();

			sources.forEach((source) => {
				const cat = source.category || 'Uncategorized';
				if (!categoryMap.has(cat)) {
					categoryMap.set(cat, []);
				}
				categoryMap.get(cat)!.push(source);
			});

			// Convert to CategoryGroup array
			categories = Array.from(categoryMap.entries()).map(([name, feeds]) => ({
				name,
				feeds,
				newFeedsText: '',
				isAdding: false
			}));

			// Sort categories
			categories.sort((a, b) => a.name.localeCompare(b.name));
		} catch (error) {
			console.error('Failed to load sources:', error);
			showMessage('Failed to load feeds', 'error');
		} finally {
			loading = false;
		}
	}

	async function createCategory() {
		if (!newCategoryName.trim()) return;

		const categoryExists = categories.some(
			(cat) => cat.name.toLowerCase() === newCategoryName.trim().toLowerCase()
		);

		if (categoryExists) {
			showMessage('Category already exists', 'error');
			return;
		}

		categories.push({
			name: newCategoryName.trim(),
			feeds: [],
			newFeedsText: '',
			isAdding: true
		});

		categories.sort((a, b) => a.name.localeCompare(b.name));
		newCategoryName = '';
	}

	async function addFeedsToCategory(category: CategoryGroup) {
		const urls = category.newFeedsText
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => line && line.startsWith('http'));

		if (urls.length === 0) {
			showMessage('No valid URLs found', 'error');
			return;
		}

		try {
			const response = await fetch('/api/sources/bulk', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					urls,
					category: category.name
				})
			});

			const data = await response.json();

			if (response.ok) {
				const failed: { url: string }[] = data.failed ?? [];
				showMessage(data.message, failed.length ? 'error' : 'success');
				// Leave any URLs that didn't work in the box so they can be fixed
				category.newFeedsText = failed.map((f) => f.url).join('\n');
				category.isAdding = failed.length > 0;
				await loadSources();
			} else {
				showMessage(data.error || 'Failed to add feeds', 'error');
			}
		} catch (error) {
			console.error('Failed to add feeds:', error);
			showMessage('Failed to add feeds', 'error');
		}
	}

	async function toggleSource(source: Source) {
		try {
			const response = await fetch(`/api/sources/${source.id}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ enabled: !source.enabled })
			});

			if (response.ok) {
				await loadSources();
			}
		} catch (error) {
			console.error('Failed to toggle source:', error);
		}
	}

	async function deleteSource(source: Source) {
		if (!confirm(`Delete "${source.name}"?`)) return;

		try {
			const response = await fetch(`/api/sources/${source.id}`, {
				method: 'DELETE'
			});

			if (response.ok) {
				await loadSources();
			}
		} catch (error) {
			console.error('Failed to delete source:', error);
		}
	}

	function showMessage(text: string, type: 'success' | 'error') {
		message = text;
		messageType = type;
		setTimeout(() => {
			message = '';
		}, 5000);
	}

	async function regenerateFeed() {
		isRegenerating = true;
		try {
			const response = await fetch('/api/batch?regenerate=true', { method: 'POST' });
			const data = await response.json();

			if (response.ok) {
				showMessage(data.message, 'success');
				// Also generate crayons for the regenerated feed
				await generateCrayons();
			} else {
				showMessage(data.message || 'Failed to regenerate feed', 'error');
			}
		} catch (error) {
			console.error('Failed to regenerate feed:', error);
			showMessage('Failed to regenerate feed', 'error');
		} finally {
			isRegenerating = false;
		}
	}

	async function fetchFeeds() {
		isFetchingFeeds = true;
		try {
			const response = await fetch('/api/batch', { method: 'POST' });
			const data = await response.json();

			if (response.ok) {
				showMessage(data.message, 'success');
				// Also generate crayons for any new articles
				await generateCrayons();
			} else {
				showMessage(data.message || 'Failed to fetch feeds', 'error');
			}
		} catch (error) {
			console.error('Failed to fetch feeds:', error);
			showMessage('Failed to fetch feeds', 'error');
		} finally {
			isFetchingFeeds = false;
		}
	}

	async function generateCrayons() {
		isGeneratingCrayons = true;
		try {
			const response = await fetch('/api/batch?crayons=true', { method: 'POST' });
			const data = await response.json();

			if (response.ok) {
				// Nothing to draw: leave up the message about what we did before this
				if (data.count > 0 || !message) showMessage(data.message, 'success');
			} else {
				showMessage(data.message || 'Failed to generate crayon drawings', 'error');
			}
		} catch (error) {
			console.error('Failed to generate crayons:', error);
			showMessage('Failed to generate crayon drawings', 'error');
		} finally {
			isGeneratingCrayons = false;
		}
	}
</script>

<svelte:head><title>Settings · Newsboy</title></svelte:head>

<Street title="Settings" small>
	<a href="/" class="px-btn plain">Back</a>
</Street>

<main>
	<div role="status">
		<p class="intro font-pixel">“Right then, let’s get yer feeds sorted, gov’nor!”</p>
		{#if message}
			<p class="message" class:bad={messageType === 'error'}>{message}</p>
		{/if}
	</div>

	<section class="px-box">
		<h2 class="font-pixel">Today’s paper</h2>
		<div class="row">
			<button class="px-btn" onclick={fetchFeeds} disabled={isFetchingFeeds}>
				{isFetchingFeeds ? 'Fetchin’…' : 'Fetch new articles'}
			</button>
			<button class="px-btn" onclick={regenerateFeed} disabled={isRegenerating}>
				{isRegenerating ? 'Pickin’…' : 'Pick today’s stories again'}
			</button>
			<button class="px-btn" onclick={generateCrayons} disabled={isGeneratingCrayons}>
				{isGeneratingCrayons ? 'Drawin’…' : 'Draw missing pictures'}
			</button>
		</div>
		<dl>
			<div><dt>Fetch</dt><dd>Downloads new articles from all your feeds, then makes today’s paper.</dd></div>
			<div><dt>Pick again</dt><dd>Clears today’s paper and chooses again from what’s already been fetched.</dd></div>
			<div><dt>Draw</dt><dd>Pip draws a picture for any story without one (uses Replicate, if it’s turned on).</dd></div>
		</dl>
		<p class="small"><a class="link" href="/crayon-playground">Crayon playground</a></p>
	</section>

	<Tastes sources={categories.flatMap((category) => category.feeds)} />

	<section class="px-box">
		<h2 class="font-pixel">Send pages to Pip</h2>
		<p>Put any page in Pip’s satchel from wherever you find it.</p>

		<h3 class="way">On a computer</h3>
		<p>Drag this up to your bookmarks bar, then click it on any page you want to keep.</p>
		<div class="row">
			<a
				class="px-btn"
				href={origin ? bookmarklet(origin) : undefined}
				onclick={(e) => {
					e.preventDefault();
					sendNote = 'Drag it to your bookmarks bar, gov’nor, don’t click it here. Ctrl+Shift+B shows the bar.';
				}}>Send to Pip</a
			>
		</div>

		<h3 class="way">On an Android phone</h3>
		<p>
			Open Newsboy in Chrome, then choose “Add to home screen” and “Install” from the ⋮ menu. After that, Newsboy is in
			the Share menu of your other apps.
		</p>

		<h3 class="way">In FreshRSS</h3>
		<p>In its settings, under Sharing, add “Shaarli”. Name it Pip and give it this address:</p>
		<div class="row address">
			<code>{origin}/save</code>
			<button type="button" class="px-btn plain" onclick={copyAddress}>Copy</button>
		</div>
		<p class="send-note" role="status">{sendNote}</p>
	</section>

	<section class="px-box">
		<h2 class="font-pixel">Pictures</h2>
		<label class="check">
			<input type="checkbox" bind:checked={pixelPictures.on} />
			<span>Turn photos into pixel art. Point at a story to see the real photo.</span>
		</label>
		<p class="small">Comics always stay sharp. This setting is remembered in this browser only.</p>
	</section>

	{#if loading}
		<p class="intro font-pixel">Lookin’ up yer feeds…</p>
	{:else}
		{#each categories as category, index (category.name)}
			<section class="px-box">
				<h2 class="font-pixel">
					{category.name}
					<span class="count">{category.feeds.length} {category.feeds.length === 1 ? 'feed' : 'feeds'}</span>
				</h2>

				{#if category.feeds.length > 0}
					<ul>
						{#each category.feeds as source (source.id)}
							<li class:off={!source.enabled}>
								<div class="feed">
									<h3>
										{source.name}
										{#if source.contentType === 'webcomic'}<span class="kind font-pixel">Comic</span>{/if}
										{#if !source.enabled}<span class="kind grey font-pixel">Off</span>{/if}
									</h3>
									<p class="url">{source.feedUrl}</p>
									{#if source.lastError}
										<p class="problem">Couldn’t fetch: {source.lastError}</p>
									{:else if source.lastFetchedAt}
										<p class="small">
											{source.lastItemCount ?? 0} items, last fetched {new Date(source.lastFetchedAt).toLocaleString()}
										</p>
									{/if}
								</div>
								<div class="row">
									<button class="px-btn plain" onclick={() => toggleSource(source)} aria-label="Turn {source.enabled ? 'off' : 'on'} {source.name}">
										Turn {source.enabled ? 'off' : 'on'}
									</button>
									<button class="px-btn red" onclick={() => deleteSource(source)} aria-label="Delete {source.name}">Delete</button>
								</div>
							</li>
						{/each}
					</ul>
				{/if}

				{#if category.isAdding}
					<label class="label" for="feeds-input-{index}">Paste feed or website addresses, one per line</label>
					<textarea
						id="feeds-input-{index}"
						class="px-input"
						bind:value={category.newFeedsText}
						placeholder="https://example.com/feed.xml&#10;https://another.com"
						rows="6"
					></textarea>
					<div class="row">
						<button class="px-btn" onclick={() => addFeedsToCategory(category)}>Add feeds</button>
						<button class="px-btn plain" onclick={() => (category.isAdding = false)}>Cancel</button>
					</div>
				{:else}
					<div class="row">
						<button class="px-btn plain" onclick={() => (category.isAdding = true)} aria-label="Add feeds to {category.name}">
							Add feeds
						</button>
					</div>
				{/if}
			</section>
		{/each}

		<section class="px-box">
			<h2 class="font-pixel">New category</h2>
			<form
				class="row"
				onsubmit={(e) => {
					e.preventDefault();
					createCategory();
				}}
			>
				<label class="sr-only" for="new-category">Category name</label>
				<input id="new-category" class="px-input name" bind:value={newCategoryName} placeholder="Politics, Gaming…" />
				<button type="submit" class="px-btn">Create</button>
			</form>
			<p class="label">Or start with one of these</p>
			<div class="row">
				{#each DEFAULT_CATEGORIES as suggestion}
					<button class="px-btn plain" onclick={() => (newCategoryName = suggestion)}>{suggestion}</button>
				{/each}
			</div>
		</section>
	{/if}
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: 32px;
		max-width: 940px;
		margin: 0 auto;
		padding: 32px 24px 72px;
	}
	.intro {
		font-size: 34px;
		line-height: 1.15;
	}
	section {
		padding: 20px 24px 24px;
	}
	h2 {
		margin-bottom: 14px;
		font-size: 36px;
		line-height: 1.1;
	}
	.count {
		margin-left: 6px;
		font-size: 24px;
		color: var(--faded-ink);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		padding: 4px;
	}
	.message {
		margin: 20px 4px 0;
		padding: 14px 18px;
		background: #1f6e5c;
		color: #fff;
		box-shadow: var(--edge);
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.message.bad {
		background: var(--red);
	}
	dl {
		margin-top: 16px;
		font-size: 15px;
		line-height: 1.5;
		color: var(--soft-ink);
	}
	dt {
		display: inline;
		font-weight: 800;
		color: var(--ink);
	}
	dt::after {
		content: ': ';
	}
	dd {
		display: inline;
	}
	.small {
		margin-top: 8px;
		font-size: 14.5px;
		color: var(--soft-ink);
	}
	.link {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 14px;
		min-height: 44px;
		font-weight: 600;
		cursor: pointer;
	}
	.check input {
		appearance: none;
		flex: none;
		width: 28px;
		height: 28px;
		margin: 4px;
		background: #fff;
		box-shadow: var(--edge);
		cursor: pointer;
	}
	.check input:checked {
		background: linear-gradient(#1f6e5c, #1f6e5c) center / 16px 16px no-repeat #fff;
	}
	ul {
		display: flex;
		flex-direction: column;
		margin-bottom: 16px;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 24px;
		padding: 14px 0;
		border-top: 4px dotted #e2c79a;
	}
	.off .feed {
		opacity: 0.7;
	}
	.feed {
		flex: 1 1 300px;
		min-width: 0;
	}
	h3 {
		font-size: 18px;
		font-weight: 800;
		overflow-wrap: anywhere;
	}
	.kind {
		display: inline-block;
		margin-left: 6px;
		padding: 1px 9px 2px;
		background: #7d5a9e;
		color: #fff;
		font-size: 19px;
	}
	.kind.grey {
		background: var(--soft-ink);
	}
	.url {
		font-size: 14.5px;
		color: var(--soft-ink);
		overflow-wrap: anywhere;
	}
	.problem {
		margin-top: 4px;
		font-size: 14.5px;
		font-weight: 700;
		color: var(--red);
		overflow-wrap: anywhere;
	}
	.way {
		margin: 20px 0 4px;
	}
	.way ~ .row {
		margin-top: 10px;
	}
	.address {
		align-items: center;
	}
	code {
		font-size: 16px;
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.send-note:not(:empty) {
		margin-top: 12px;
		font-weight: 700;
	}
	.label {
		display: block;
		margin: 16px 0 10px;
		font-size: 15px;
		font-weight: 700;
	}
	textarea {
		display: block;
		width: calc(100% - 8px);
		margin: 4px 4px 16px;
	}
	.name {
		flex: 1 1 240px;
	}
	@media (max-width: 640px) {
		main {
			padding: 24px 16px 56px;
		}
		section {
			padding: 18px 16px 20px;
		}
	}
</style>
