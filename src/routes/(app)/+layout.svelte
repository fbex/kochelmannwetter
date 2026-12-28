<script lang="ts">
	import { flushSync, onMount, tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AlertDialog from '#lib/components/AlertDialog.svelte';
	import Credits from '#lib/components/Credits.svelte';
	import LinkPreview from '#lib/components/LinkPreview.svelte';
	import { momentAt } from '#lib/components/moment.ts';
	import Overview from '#lib/components/Overview.svelte';
	import RadarDialog from '#lib/components/RadarDialog.svelte';
	import SearchDialog from '#lib/components/SearchDialog.svelte';
	import Modern from '#lib/components/Modern.svelte';
	import {
		describeAge,
		describeAlerts,
		describeProblems,
		ERROR_MESSAGES
	} from '#lib/format/describe.ts';
	import { localDate } from '#lib/format/format.ts';
	import { placeHash, placeIdFromHash } from '#lib/format/place-link.ts';
	import { HERE_ID } from '#lib/state/places.svelte.ts';
	import { Theme } from '#lib/state/theme.svelte.ts';
	import { View } from '#lib/state/view.svelte.ts';
	import type { Place } from '#lib/weather/types.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** The parts of the retro look, only on its page. */
	const retro = $derived(page.data.retro);

	const MINUTE = 60_000;

	const view = new View();
	const { places, weather, overviewWeather } = view;
	const theme = new Theme();
	const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)', false);

	/** False in the prerendered page, which cannot know the stored places. */
	let ready = $state(false);
	let openDialog = $state<'search' | 'alerts' | 'radar' | null>(null);
	let overviewOpen = $state(false);
	/** Id of the place whose strip in the overview turns into the full view and back. */
	let growing = $state<string | null>(null);
	/** Follows the system setting until the user presses the button. */
	let paused = $derived(reducedMotion.current);
	let searchButton = $state<HTMLButtonElement>();
	let heading = $state<HTMLHeadingElement>();

	const place = $derived(view.place);
	const forecast = $derived(weather.forecast);
	const hash = $derived(place && placeHash(place));
	/** Both looks show the same state, so changing the look keeps the place and the moment. */
	const look = $derived(retro ? 'retro' : undefined);
	const pathIn = $derived(
		(look: 'retro' | undefined) =>
			resolve(look === 'retro' ? '/(app)/retro' : '/(app)') + (hash ?? '')
	);
	/** Null if the place cannot become a favourite. */
	const favourite = $derived(place && place.id !== HERE_ID ? places.selectedIsFavourite : null);

	const moment = $derived(
		forecast && place ? momentAt(forecast, place, view.now, view.hours) : null
	);
	const today = $derived(forecast ? localDate(view.now, forecast.timeZone) : '');

	/** Follows the chosen moment whenever the forecast is not confirmed by the weather service. */
	const age = $derived(
		forecast && (weather.saved || weather.error)
			? `, ${describeAge(forecast.current.time, view.now, forecast.timeZone)}`
			: ''
	);

	/** Said in place of the weather when there is none. */
	const notice = $derived.by(() => {
		if (moment) return null;
		if (weather.error && place) {
			return {
				title: `Kein Wetter für ${place.name}`,
				text: ERROR_MESSAGES[weather.error],
				failed: true,
				action: 'Noch einmal versuchen',
				run: () => void retry(() => weather.load(place))
			};
		}
		const search = { action: 'Ort suchen', run: () => (openDialog = 'search') };
		if (view.link === 'unknown') {
			return {
				title: 'Dieser Link führt zu keinem Ort',
				text: 'Vielleicht wurde er beim Kopieren abgeschnitten. Suche den Ort stattdessen.',
				failed: true,
				...search
			};
		}
		if (view.link && view.link !== 'loading') {
			return {
				title: 'Der Ort lässt sich nicht laden',
				text: ERROR_MESSAGES[view.link],
				failed: true,
				action: 'Noch einmal versuchen',
				run: () => void retry(openLink)
			};
		}
		if (ready && !place && !view.link) {
			return {
				title: 'Welches Wetter interessiert dich?',
				text: 'Suche einen Ort oder verwende deinen Standort.',
				failed: false,
				...search
			};
		}
		return null;
	});

	/** What is missing or old, below the weather. */
	const notes = $derived(describeProblems(weather));

	const alertText = $derived(forecast && describeAlerts(view.alerts, view.now, forecast.timeZone));

	onMount(() => {
		view.now = Date.now();
		theme.restore();
		places.restore();
		ready = true;
		void openLink();

		const update = () => {
			if (document.hidden) return;
			view.now = Date.now();
			if (place) weather.refresh(place);
			// Not openLink, which would close a search that the user has opened in the meantime.
			else if (view.link === 'network') void view.open(placeIdFromHash(location.hash));
			if (overviewOpen) overviewWeather.refresh(places.tabs);
		};
		const timer = setInterval(update, MINUTE);
		document.addEventListener('visibilitychange', update);
		window.addEventListener('online', update);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', update);
			window.removeEventListener('online', update);
			view.cancel();
		};
	});

	/** The address follows the place, so that a bookmark or a reload leads back to it. */
	$effect(() => {
		if (!ready || view.link || location.hash === (hash ?? '')) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- pathIn does
		void goto(pathIn(look), { replace: true, shallow: true });
	});

	/** Shows the place of the current address. */
	async function openLink() {
		openDialog = null;
		overviewOpen = false;
		// Without a place in it, this can be an entry in the history from before a place had an address.
		if (location.hash) await view.open(placeIdFromHash(location.hash));
		else await view.openOwn();
	}

	function select(next: Place) {
		void closeDialog();
		overviewOpen = false;
		view.hours = 0;
		view.select(next);
	}

	/** The sky of the chosen place grows out of its strip and shrinks back into it. */
	function morph(update: () => void) {
		if (reducedMotion.current || !('startViewTransition' in document)) update();
		else document.startViewTransition(() => flushSync(update));
	}

	function openOverview() {
		scrollTo(0, 0);
		view.now = Date.now();
		if (place && weather.loaded) overviewWeather.remember(place, weather.loaded);
		overviewWeather.refresh(places.tabs);
		growing = place?.id ?? null;
		morph(() => (overviewOpen = true));
	}

	function closeOverview() {
		if (!overviewOpen) return;
		overviewWeather.cancel();
		morph(() => (overviewOpen = false));
	}

	/** Keeps the chosen moment. */
	function openFromOverview(next: Place) {
		// The strip needs its name before the browser takes the first picture.
		flushSync(() => (growing = next.id));
		overviewWeather.cancel();
		morph(() => {
			overviewOpen = false;
			if (next.id !== place?.id) view.select(next);
		});
	}

	async function closeDialog() {
		openDialog = null;
		await tick();
		// The button that opened the dialog can be gone by now.
		if (document.activeElement === document.body) searchButton?.focus();
	}

	async function retry(load: () => Promise<void>) {
		await load();
		await tick();
		// The button disappears while loading, so the focus moves to the result.
		if (document.activeElement === document.body) heading?.focus();
	}
</script>

<svelte:window onhashchange={openLink} />

<svelte:head>
	<title>{place ? `${place.name} · Kochelmannwetter` : 'Kochelmannwetter'}</title>
	<meta
		name="description"
		content="Aktuelles Wetter, Vorhersage für 24 Stunden und zehn Tage und amtliche Warnungen, ohne Werbung und Tracking."
	/>
</svelte:head>

<LinkPreview retro={retro !== undefined} />

{#snippet credits()}
	<Credits retroPath={retro ? undefined : pathIn('retro')} />
{/snippet}

{#if retro}
	<retro.Retro
		places={places.tabs}
		{place}
		{forecast}
		moment={moment && { ...moment, label: moment.label + age }}
		{notice}
		{notes}
		loading={view.loading}
		path={hash && pathIn('retro')}
		usualPath={pathIn(undefined)}
		alert={alertText}
		hasRadar={view.hasRadar}
		airQuality={weather.airQuality}
		now={view.now}
		{today}
		bind:hours={view.hours}
		bind:heading
		bind:searchButton
		{favourite}
		dark={theme.dark}
		{paused}
		still={reducedMotion.current}
		covered={overviewOpen || openDialog === 'radar'}
		{credits}
		onselect={select}
		onfavourite={() => places.toggleFavourite()}
		onoverview={openOverview}
		onsearch={() => (openDialog = 'search')}
		onpause={() => (paused = !paused)}
		ontheme={() => theme.toggle()}
		onradar={() => (openDialog = 'radar')}
		onalerts={() => (openDialog = 'alerts')}
	/>
{:else}
	<Modern
		places={places.tabs}
		{place}
		{forecast}
		{moment}
		{age}
		{notice}
		{notes}
		{ready}
		loading={view.loading}
		saved={weather.saved}
		path={hash && pathIn(undefined)}
		alert={alertText}
		hasRadar={view.hasRadar}
		airQuality={weather.airQuality}
		now={view.now}
		{today}
		bind:hours={view.hours}
		bind:heading
		bind:searchButton
		{favourite}
		dark={theme.dark}
		{paused}
		{overviewOpen}
		radarOpen={openDialog === 'radar'}
		{credits}
		onselect={select}
		onfavourite={() => places.toggleFavourite()}
		onoverview={openOverview}
		onsearch={() => (openDialog = 'search')}
		onpause={() => (paused = !paused)}
		ontheme={() => theme.toggle()}
		onradar={() => (openDialog = 'radar')}
		onalerts={() => (openDialog = 'alerts')}
	/>
{/if}

{#if overviewOpen}
	<Overview
		places={places.tabs}
		weatherOf={(shown: Place) => overviewWeather.of(shown)}
		now={view.now}
		bind:hours={view.hours}
		dark={theme.dark}
		{paused}
		{growing}
		coarse={retro ? { pixel: 3, onframe: retro.ditherCanvas } : undefined}
		onselect={openFromOverview}
		onsearch={() => (openDialog = 'search')}
		onpause={() => (paused = !paused)}
		ontheme={() => theme.toggle()}
		onclose={closeOverview}
	/>
{/if}
{#if openDialog === 'search'}
	<SearchDialog onselect={select} onclose={closeDialog} />
{:else if openDialog === 'alerts' && forecast}
	<AlertDialog
		alerts={view.alerts}
		now={view.now}
		timeZone={forecast.timeZone}
		onclose={closeDialog}
	/>
{:else if openDialog === 'radar' && forecast && place}
	<RadarDialog
		{place}
		now={view.now}
		dark={theme.dark}
		timeZone={forecast.timeZone}
		onclose={closeDialog}
	/>
{/if}

{@render children()}

<style>
	/* Both looks and the overview take part in the transition. */
	:global(::view-transition-group(sky)) {
		animation-duration: 0.55s;
		animation-timing-function: cubic-bezier(0.3, 0.8, 0.2, 1);
	}

	/* Strip and full view have different proportions. Cropped, neither of them looks squeezed. */
	:global(::view-transition-old(sky)),
	:global(::view-transition-new(sky)) {
		height: 100%;
		object-fit: cover;
		object-position: 50% 0;
	}

	/* Gone before it is so large that its text covers the new one. */
	:global(::view-transition-old(sky)) {
		animation-duration: 0.18s;
	}
</style>
