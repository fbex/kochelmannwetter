<script lang="ts">
	import { onMount } from 'svelte';
	import { updated } from '$app/state';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Browsers may put off looking for a new service worker. The offline copy would then stay old.
	onMount(async () => {
		if (!('serviceWorker' in navigator)) return;
		const registration = await navigator.serviceWorker.getRegistration();
		await registration?.update().catch(() => {}); // fails without a network
	});

	/**
	 * An installed app can stay open for days. SvelteKit looks for a new version whenever the app
	 * comes to the front, and the reload waits until nobody is looking.
	 */
	function reloadIfOutdated() {
		if (updated.current && document.hidden && navigator.onLine) location.reload();
	}
</script>

<svelte:document onvisibilitychange={reloadIfOutdated} />

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
	<link rel="manifest" href="/manifest.webmanifest" />
</svelte:head>

{@render children()}
