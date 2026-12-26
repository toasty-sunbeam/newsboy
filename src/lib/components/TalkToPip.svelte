<script lang="ts">
	// Tell Pip what you'd like to read, in your own words
	import { repick } from '$lib/tuning';

	let {
		onrepicked
	}: {
		/** Today's stories have been picked again. Reload them, and say how many on the page are new. */
		onrepicked: () => Promise<number>;
	} = $props();

	let message = $state('');
	let reply = $state('');
	let status = $state('');
	let working: '' | 'listening' | 'picking' = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const said = message.trim();
		if (!said || working) return;
		working = 'listening';
		status = '';
		try {
			const response = await fetch('/api/tune', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ message: said })
			});
			const answer = await response.json().catch(() => ({}));
			if (!response.ok) {
				reply = answer.error ?? 'Blimey, I didn’t catch that, gov’nor. Say it again?';
				return;
			}
			reply = answer.reply;
			message = '';
			if (answer.changed) await pickAgain();
		} catch (err) {
			console.error('Failed to talk to Pip:', err);
			reply = 'I can’t hear ya, gov’nor! Give it another go?';
		} finally {
			working = '';
		}
	}

	async function pickAgain() {
		working = 'picking';
		status = 'Goin’ through today’s stories again…';
		try {
			const { judgedBy } = await repick();
			const fresh = await onrepicked();
			status =
				fresh === 0
					? 'Nothin’ on the page needed swappin’. I’ll remember for the next lot.'
					: `Swapped ${fresh} ${fresh === 1 ? 'story' : 'stories'} on the page.`;
			if (judgedBy === 'words') status += ' I couldn’t read ’em proper, mind, so I only matched the words.';
		} catch (err) {
			console.error('Failed to pick stories again:', err);
			status = 'I’ve remembered that, but couldn’t swap today’s stories. Tomorrow’s will be right.';
		}
	}
</script>

<div class="talk">
	<form onsubmit={submit}>
		<label for="tell-pip">Tell me what ya fancy readin’</label>
		<div class="row">
			<input
				id="tell-pip"
				class="px-input"
				bind:value={message}
				placeholder="Less politics, more robots…"
				maxlength="500"
				autocomplete="off"
				enterkeyhint="send"
			/>
			<button type="submit" class="px-btn" disabled={!!working}>{working ? 'Hang on…' : 'Tell Pip'}</button>
		</div>
	</form>
	<div role="status">
		{#if reply}<p class="reply font-pixel">“{reply}”</p>{/if}
		{#if status}<p class="status">{status}</p>{/if}
	</div>
	<a href="/settings#tastes">What Pip knows about ya</a>
</div>

<style>
	.talk {
		margin-top: 18px;
		padding-top: 16px;
		border-top: 4px dotted #5d8ba0;
	}
	label {
		font-size: 16px;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		margin: 10px 4px 4px;
	}
	.px-input {
		flex: 1 1 220px;
	}
	.reply {
		margin-top: 16px;
		font-size: 26px;
		line-height: 1.15;
		color: var(--gold);
		overflow-wrap: anywhere;
	}
	.status {
		margin-top: 6px;
		font-size: 16px;
		color: #cfe6ea;
	}
	a {
		display: inline-block;
		margin-top: 12px;
		font-size: 15px;
		color: #cfe6ea;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
