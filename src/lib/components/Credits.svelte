<script lang="ts">
	import LegalLinks from './LegalLinks.svelte';
	import RetroLink from './RetroLink.svelte';
	import SourceLink from './SourceLink.svelte';

	/** `retroPath` leads to the retro look. Left out where it is already open. */
	let { retroPath }: { retroPath?: string } = $props();
</script>

<p class="credits">
	Wetterdaten: <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0). Luftqualität und
	Pollen: <a href="https://atmosphere.copernicus.eu/">Copernicus</a> über Open-Meteo. Warnungen:
	<a href="https://www.dwd.de/">Deutscher Wetterdienst</a> über
	<a href="https://brightsky.dev/">Bright Sky</a>. Deine IP-Adresse und der gerundete Ort gehen
	direkt an diese Dienste.
</p>
<div class="links">
	<LegalLinks />
	<SourceLink />
	{#if retroPath}<RetroLink path={retroPath} />{/if}
</div>

<style>
	.credits {
		max-width: 48em;
		margin: 0;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 24px;
	}
</style>
