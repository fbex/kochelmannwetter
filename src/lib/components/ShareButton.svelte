<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from './Icon.svelte';

	/** `hash` is the address of the place, see src/lib/format/place-link.ts. */
	let { name, hash }: { name: string; hash: `#${string}` } = $props();

	const FEEDBACK_TIME = 3000;

	let feedback = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => () => clearTimeout(timer));

	async function share() {
		const url = new URL(resolve(`/${hash}`), location.origin).href;
		if ('share' in navigator) {
			try {
				await navigator.share({ title: `Wetter in ${name}`, url });
				return;
			} catch (error) {
				// The user closed the menu. Any other failure still leaves the clipboard.
				if (error instanceof DOMException && error.name === 'AbortError') return;
			}
		}
		try {
			await navigator.clipboard.writeText(url);
			feedback = 'Link kopiert';
		} catch {
			feedback = 'Kopieren nicht möglich';
		}
		clearTimeout(timer);
		timer = setTimeout(() => (feedback = ''), FEEDBACK_TIME);
	}
</script>

<button class="share" aria-label="{name} teilen" onclick={share}>
	<Icon name={feedback === 'Link kopiert' ? 'check' : 'share'} />
	<span class={{ idle: !feedback }}>{feedback || 'Teilen'}</span>
</button>
<span class="visually-hidden" role="status">{feedback}</span>

<style>
	/* Phones only have room for the icon. */
	@media (max-width: 780px) {
		.idle {
			display: none;
		}
	}
</style>
