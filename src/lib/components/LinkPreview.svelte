<script lang="ts">
	import { SITE_ORIGIN } from '$app/env/public';

	let { retro }: { retro: boolean } = $props();

	/** What messengers show of a shared link. */
	const preview = $derived(
		retro
			? {
					title: 'Wetter wie früher',
					description: 'Wetterfrosch, Regenbogenschrift und die echte Vorhersage für deinen Ort.',
					image: '/link-preview-retro.jpg',
					imageText:
						'Frosch aus Pixeln auf einer Temperaturkurve unter einem Himmel in groben Pixeln'
				}
			: {
					title: 'Der Himmel über deinem Ort',
					description:
						'Aktuelles Wetter, Vorhersage und amtliche Warnungen, ohne Werbung und Tracking.',
					image: '/link-preview.jpg',
					imageText:
						'Abendhimmel mit leuchtenden Wolken, darunter eine Temperaturkurve als Horizont'
				}
	);
</script>

<svelte:head>
	<!-- The preview of a shared link. What belongs here and what does not: docs/architecture.md. -->
	<meta property="og:type" content="website" />
	<meta property="og:locale" content="de_DE" />
	<meta property="og:site_name" content="Kochelmannwetter" />
	<meta property="og:title" content={preview.title} />
	<meta property="og:description" content={preview.description} />
	{#if SITE_ORIGIN}
		<meta property="og:image" content="{SITE_ORIGIN}{preview.image}" />
		<meta property="og:image:type" content="image/jpeg" />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta property="og:image:alt" content={preview.imageText} />
		<meta name="twitter:card" content="summary_large_image" />
	{/if}
</svelte:head>
