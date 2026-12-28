<script lang="ts">
	import { flushSync, onMount, tick } from 'svelte';
	import { SITE_ORIGIN } from '$app/env/public';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AlertDialog from '#lib/components/AlertDialog.svelte';
	import DayList from '#lib/components/DayList.svelte';
	import Facts from '#lib/components/Facts.svelte';
	import Horizon from '#lib/components/Horizon.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import LegalLinks from '#lib/components/LegalLinks.svelte';
	import Overview from '#lib/components/Overview.svelte';
	import PlaceTabs from '#lib/components/PlaceTabs.svelte';
	import RadarDialog from '#lib/components/RadarDialog.svelte';
	import RetroLink from '#lib/components/RetroLink.svelte';
	import SearchDialog from '#lib/components/SearchDialog.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import Sky from '#lib/components/Sky.svelte';
	import SourceLink from '#lib/components/SourceLink.svelte';
	import {
		describeAge,
		describeAlertPeriod,
		describeOutlook,
		ERROR_MESSAGES,
		formatAlertEvent
	} from '#lib/format/describe.ts';
	import {
		formatDay,
		formatDegrees,
		formatNumber,
		formatTime,
		localDate
	} from '#lib/format/format.ts';
	import { placeHash, placeIdFromHash } from '#lib/format/place-link.ts';
	import { IDLE_SCENE, sceneFrom } from '#lib/sky/scene.ts';
	import { OverviewWeather } from '#lib/state/overview-weather.svelte.ts';
	import { HERE_ID, Places } from '#lib/state/places.svelte.ts';
	import { Theme } from '#lib/state/theme.svelte.ts';
	import { Weather } from '#lib/state/weather.svelte.ts';
	import { fetchPlace, WeatherError, type WeatherErrorReason } from '#lib/weather/index.ts';
	import { sunPosition } from '#lib/weather/sun.ts';
	import { nextChange, sampleAt } from '#lib/weather/timeline.ts';
	import type { Place } from '#lib/weather/types.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** The parts of the retro look, only on its page. */
	const retro = $derived(page.data.retro);

	const HOUR = 3_600_000;
	const MINUTE = 60_000;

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

	const places = new Places();
	const theme = new Theme();
	const weather = new Weather();
	const overviewWeather = new OverviewWeather();
	const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)', false);

	/** False in the prerendered page, which cannot know the stored places. */
	let ready = $state(false);
	let now = $state(0);
	/** Hours between now and the moment the page shows. */
	let hours = $state(0);
	let openDialog = $state<'search' | 'alerts' | 'radar' | null>(null);
	let overviewOpen = $state(false);
	/** Id of the place whose strip in the overview turns into the full view and back. */
	let growing = $state<string | null>(null);
	/** Follows the system setting until the user presses the button. */
	let paused = $derived(reducedMotion.current);
	let searchButton = $state<HTMLButtonElement>();
	let heading = $state<HTMLHeadingElement>();

	/** An address that does not lead to a place yet. Null as soon as a place is shown. */
	let link = $state<'loading' | 'unknown' | WeatherErrorReason | null>(null);
	let linkController: AbortController | null = null;

	/** Never the user's own place while a link is open: it would look like the linked one. */
	const place = $derived(link ? null : places.selected);
	const hash = $derived(place && placeHash(place));
	/** Both looks show the same state, so changing the look keeps the place and the moment. */
	const look = $derived(retro ? 'retro' : undefined);
	const pathIn = $derived(
		(look: 'retro' | undefined) =>
			resolve(look === 'retro' ? '/(app)/retro' : '/(app)') + (hash ?? '')
	);
	const loading = $derived(weather.loading || link === 'loading');
	const forecast = $derived(weather.forecast);
	const alerts = $derived(
		(weather.alerts?.status === 'ok' ? weather.alerts.alerts : []).filter(
			({ expires }) => expires === null || expires > now
		)
	);

	/** The radar only covers Germany. The alerts tell whether the device's location lies there. */
	const hasRadar = $derived(
		place?.countryCode
			? place.countryCode === 'DE'
			: weather.alerts !== null && weather.alerts.status !== 'not-covered'
	);

	/** Everything the page says about the chosen moment. */
	const moment = $derived.by(() => {
		if (!forecast || !place) return null;
		const { timeZone } = forecast;
		// Later moments snap to quarter hours, so that they read as round times.
		const time = hours === 0 ? now : Math.round((now + hours * HOUR) / (15 * MINUTE)) * 15 * MINUTE;
		const sample = sampleAt(forecast, time);
		const sun = sunPosition(time, place.latitude, place.longitude);
		const day = formatDay(localDate(time, timeZone), localDate(now, timeZone));
		const clock = formatTime(time, timeZone);
		const isDay = sun.elevation > -0.833;
		return {
			time,
			isDay,
			label: hours === 0 ? 'Jetzt' : `${day}, ${clock} Uhr`,
			shortLabel: hours === 0 ? 'Jetzt' : clock,
			sample,
			outlook: describeOutlook(sample.condition, isDay, nextChange(forecast, time), timeZone),
			scene: sceneFrom(sample, sun)
		};
	});

	/** Follows the chosen moment whenever the forecast is not confirmed by the weather service. */
	const age = $derived(
		forecast && (weather.saved || weather.error)
			? `, ${describeAge(forecast.current.time, now, forecast.timeZone)}`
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
		if (link === 'unknown') {
			return {
				title: 'Dieser Link führt zu keinem Ort',
				text: 'Vielleicht wurde er beim Kopieren abgeschnitten. Suche den Ort stattdessen.',
				failed: true,
				...search
			};
		}
		if (link && link !== 'loading') {
			return {
				title: 'Der Ort lässt sich nicht laden',
				text: ERROR_MESSAGES[link],
				failed: true,
				action: 'Noch einmal versuchen',
				run: () => void retry(openLink)
			};
		}
		if (ready && !place && !link) {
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
	const notes = $derived.by(() => {
		const all: { text: string; urgent: boolean }[] = [];
		if (weather.alerts?.status === 'unavailable')
			all.push({ text: 'Amtliche Warnungen sind gerade nicht abrufbar.', urgent: false });
		else if (weather.saved && !weather.alerts)
			all.push({ text: 'Amtliche Warnungen werden abgerufen …', urgent: false });
		if (weather.error)
			all.push({
				text:
					weather.error === 'network'
						? 'Keine Verbindung. Du siehst die letzte Vorhersage.'
						: 'Die Aktualisierung hat nicht geklappt. Du siehst die letzte Vorhersage.',
				urgent: true
			});
		return all;
	});

	/** For example "Sturmböen ab morgen, 03:00 Uhr (+1)". */
	const alertText = $derived(
		forecast && alerts.length > 0
			? [
					formatAlertEvent(alerts[0].event),
					describeAlertPeriod(alerts[0], now, forecast.timeZone),
					alerts.length > 1 ? `(+${alerts.length - 1})` : ''
				]
					.join(' ')
					.trim()
			: null
	);

	const today = $derived(forecast ? localDate(now, forecast.timeZone) : '');

	onMount(() => {
		now = Date.now();
		theme.restore();
		places.restore();
		ready = true;
		if (location.hash) void openLink();
		else if (place) void weather.load(place);

		const update = () => {
			if (document.hidden) return;
			now = Date.now();
			if (place) weather.refresh(place);
			else if (link === 'network') void openLink();
			if (overviewOpen) overviewWeather.refresh(places.tabs);
		};
		const timer = setInterval(update, MINUTE);
		document.addEventListener('visibilitychange', update);
		window.addEventListener('online', update);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', update);
			window.removeEventListener('online', update);
			linkController?.abort();
			weather.cancel();
			overviewWeather.cancel();
		};
	});

	/** The address follows the place, so that a bookmark or a reload leads back to it. */
	$effect(() => {
		if (!ready || link || location.hash === (hash ?? '')) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- pathIn does
		void goto(pathIn(look), { replace: true, shallow: true });
	});

	/** Shows the place of the current address. */
	async function openLink() {
		linkController?.abort();
		const id = placeIdFromHash(location.hash);
		const controller = new AbortController();
		linkController = controller;
		weather.cancel();
		openDialog = null;
		overviewOpen = false;
		if (!location.hash) {
			// Back to an entry in the history from before a place had an address.
			link = null;
			places.leave();
			if (place) await weather.load(place);
			return;
		}
		if (!id) {
			link = 'unknown';
			return;
		}
		link = 'loading';
		try {
			const linked = places.find(id) ?? (await fetchPlace(id, { signal: controller.signal }));
			if (controller.signal.aborted) return;
			if (!linked) {
				link = 'unknown';
				return;
			}
			places.visit(linked);
			link = null;
			hours = 0;
			now = Date.now();
			await weather.load(linked);
		} catch (error) {
			if (controller.signal.aborted) return;
			link = error instanceof WeatherError ? error.reason : 'service';
		}
	}

	function select(next: Place) {
		void closeDialog();
		overviewOpen = false;
		hours = 0;
		show(next);
	}

	function show(next: Place) {
		linkController?.abort();
		link = null;
		now = Date.now();
		// Before the place changes, because that deletes what is known about the own location.
		const loaded = overviewWeather.fresh(next);
		places.select(next);
		if (loaded) weather.show(next, loaded);
		else void weather.load(next);
	}

	/** The sky of the chosen place grows out of its strip and shrinks back into it. */
	function morph(update: () => void) {
		if (reducedMotion.current || !('startViewTransition' in document)) update();
		else document.startViewTransition(() => flushSync(update));
	}

	function openOverview() {
		scrollTo(0, 0);
		now = Date.now();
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
			if (next.id !== place?.id) show(next);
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

{#snippet credits()}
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
		{#if !look}<RetroLink path={pathIn('retro')} />{/if}
	</div>
{/snippet}

{#if retro}
	<retro.Retro
		places={places.tabs}
		{place}
		{forecast}
		moment={moment && { ...moment, label: moment.label + age }}
		{notice}
		{notes}
		{loading}
		path={hash && pathIn('retro')}
		usualPath={pathIn(undefined)}
		alert={alertText}
		{hasRadar}
		airQuality={weather.airQuality}
		{now}
		{today}
		bind:hours
		bind:heading
		bind:searchButton
		favourite={place && place.id !== HERE_ID ? places.selectedIsFavourite : null}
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
	<main>
		<div
			class={['hero', { full: ready && !moment && !loading }]}
			style:view-transition-name={overviewOpen ? null : 'sky'}
		>
			<Sky
				scene={moment?.scene ?? IDLE_SCENE}
				dark={theme.dark}
				paused={paused || overviewOpen || openDialog === 'radar'}
			/>
			<div class="page-width">
				<header>
					{#if places.tabs.length > 1}
						<button
							class="all-places"
							aria-label="{place ? `${place.name}, alle` : 'Alle'} Orte im Überblick"
							onclick={openOverview}
						>
							<Icon name="overview" />
							<span>{place?.name ?? 'Orte'}</span>
						</button>
					{/if}
					<div class={['tabs', { several: places.tabs.length > 1 }]}>
						<PlaceTabs places={places.tabs} selected={place} onselect={select} />
					</div>
					{#if place && place.id !== HERE_ID}
						<button
							class="tool"
							aria-label="{place.name} als Favorit"
							aria-pressed={places.selectedIsFavourite}
							onclick={() => places.toggleFavourite()}
						>
							<Icon name="star" filled={places.selectedIsFavourite} />
						</button>
					{/if}
					<button
						class="tool"
						aria-label="Ort suchen"
						bind:this={searchButton}
						onclick={() => (openDialog = 'search')}
					>
						<Icon name="search" />
					</button>
					<button
						class="tool"
						aria-label={paused ? 'Bewegung starten' : 'Bewegung anhalten'}
						onclick={() => (paused = !paused)}
					>
						<Icon name={paused ? 'play' : 'pause'} />
					</button>
					<button
						class="tool"
						aria-label={theme.dark ? 'Helles Design' : 'Dunkles Design'}
						onclick={() => theme.toggle()}
					>
						<Icon name="theme" />
					</button>
				</header>

				<!-- Always there, because screen readers only announce changes of an existing element. -->
				<p class="visually-hidden" role="status">
					{#if place && forecast && !weather.saved}
						Wetter in {place.name} ist geladen
					{:else if loading}
						Wetter wird geladen …
					{/if}
				</p>

				<div class={['now', { grounded: moment }]}>
					{#if moment && forecast && place}
						<h1 class="visually-hidden" tabindex="-1" bind:this={heading}>
							Wetter in {place.name}
						</h1>
						<p class="when">{moment.label}<span class="age">{age}</span></p>
						<p class="temperature">{formatDegrees(moment.sample.temperature)}</p>
						<p class="outlook">{moment.outlook}</p>
						<p class="details">
							Gefühlt {formatDegrees(moment.sample.feelsLike)}, Wind
							{formatNumber(moment.sample.windSpeed)} km/h
						</p>
						{#if hasRadar || hash || alerts.length > 0}
							<div class={['actions', { shared: hasRadar && alerts.length > 0 }]}>
								{#if hasRadar}
									<button
										class="action"
										aria-label="Regenradar"
										onclick={() => (openDialog = 'radar')}
									>
										<Icon name="radar" /> <span><span class="long">Regen</span>radar</span>
									</button>
								{/if}
								{#if hash}
									{#key hash}<ShareButton name={place.name} path={pathIn(look)} />{/key}
								{/if}
								{#if alertText}
									<button class="alert" onclick={() => (openDialog = 'alerts')}>
										<Icon name="warning" />
										<span>{alertText}</span>
									</button>
								{/if}
							</div>
						{/if}
						{#each notes as { text, urgent } (text)}
							<p class="details" role={urgent ? 'status' : undefined}>{text}</p>
						{/each}
					{:else if notice}
						<h1 class="outlook" tabindex="-1" bind:this={heading}>{notice.title}</h1>
						<p class="details" role={notice.failed ? 'alert' : undefined}>{notice.text}</p>
						<button class="action" onclick={notice.run}>
							{#if notice.action === 'Ort suchen'}<Icon name="search" />{/if}
							{notice.action}
						</button>
					{:else}
						<h1 class="visually-hidden">Kochelmannwetter</h1>
						<p class="when" aria-hidden="true">{ready ? 'Wetter wird geladen …' : ''}</p>
						<noscript><p class="outlook">Diese Seite braucht JavaScript.</p></noscript>
					{/if}
				</div>
			</div>
			{#if moment && forecast}
				<Horizon
					{forecast}
					start={now}
					bind:hours
					label={moment.shortLabel}
					valueText="{moment.label}, {formatDegrees(moment.sample.temperature)}, {moment.outlook}"
				/>
			{/if}
		</div>

		{#if forecast && place}
			<div class="page-width overview">
				<DayList days={forecast.daily.filter(({ date }) => date >= today)} {today} />
				<Facts {forecast} {place} {today} {now} airQuality={weather.airQuality} />
			</div>
		{/if}
	</main>

	<footer class="page-width">{@render credits()}</footer>
{/if}

{#if overviewOpen}
	<Overview
		places={places.tabs}
		weatherOf={(shown: Place) => overviewWeather.of(shown)}
		{now}
		bind:hours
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
	<AlertDialog {alerts} {now} timeZone={forecast.timeZone} onclose={closeDialog} />
{:else if openDialog === 'radar' && forecast && place}
	<RadarDialog {place} {now} dark={theme.dark} timeZone={forecast.timeZone} onclose={closeDialog} />
{/if}

{@render children()}

<style>
	/* Keeps the footer below the screen, so that it does not jump when the forecast arrives. */
	main {
		min-height: calc(100svh + var(--behind-toolbar));
	}

	.hero {
		position: relative;
		isolation: isolate;
		min-height: var(--sky-height);
		overflow: hidden;
		background: linear-gradient(#1f3a63, #6f8db3);
		color: #fff;
	}

	/* Without the temperature curve, no ground follows. The sky reaches the edge of the screen. */
	.full {
		height: calc(var(--sky-height) + var(--behind-toolbar));
	}

	header {
		display: flex;
		align-items: center;
		gap: 4px 12px;
		padding-top: 14px;
	}

	.tabs {
		display: flex;
		flex: 1;
	}

	.all-places {
		display: flex;
		gap: 9px;
		align-items: center;
		min-width: 44px;
		height: 44px;
		margin-left: -11px;
		padding-inline: 11px;
	}

	/* The tabs next to it show the name. */
	.all-places span {
		display: none;
	}

	.tool {
		display: grid;
		flex: none;
		place-items: center;
		width: 44px;
		height: 44px;
	}

	.now {
		padding-top: clamp(14px, 5vh, 88px);
		text-shadow: 0 1px 24px #0005;
	}

	/* Keeps the text clear of the curve and the label of its knob. A long text makes the sky taller. */
	.grounded {
		padding-bottom: 232px;
	}

	.when {
		margin: 0;
		font-size: 17px;
		font-weight: 550;
	}

	.age {
		font-weight: 400;
	}

	/* Large and light. The strokes stay as strong as those of the sentence below. */
	.temperature {
		margin: 0 0 0 -0.055em;
		font-size: clamp(144px, 27vh, 340px);
		font-weight: 300;
		line-height: 0.94;
		letter-spacing: -0.065em;
	}

	.outlook {
		max-width: 15em;
		margin: 14px 0 0;
		font-size: clamp(26px, 1.4vw + 20px, 52px);
		font-weight: 500;
		line-height: 1.12;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}

	.details {
		max-width: 34em;
		margin: 10px 0 0;
		font-size: 17px;
	}

	@media (prefers-reduced-motion: no-preference) {
		.now > :global(*) {
			animation: rise 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
		}

		.now > :global(:nth-child(n + 4)) {
			animation-delay: 0.08s;
		}

		@keyframes rise {
			from {
				opacity: 0;
				translate: 0 14px;
			}
		}
	}

	.actions {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 18px;
	}

	.alert,
	.action,
	.actions > :global(.share) {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 6px 16px 6px 12px;
		border-radius: 22px;
		background: #10141c8c;
		box-shadow: inset 0 0 0 1px #ffffff2e;
		backdrop-filter: blur(18px) saturate(1.5);
		font-weight: 600;
		text-align: left;
	}

	.alert {
		color: #ffd48a;
		font-size: 15px;
	}

	.action {
		padding-inline: 16px;
	}

	.now > .action {
		margin-top: 18px;
	}

	.overview {
		display: grid;
		grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
		gap: clamp(32px, 6vw, 88px);
		/* The first heading starts below the screen, not behind the toolbar. */
		padding-block: max(48px, var(--behind-toolbar)) 36px;
	}

	footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 6px 48px;
		padding-block: 16px 34px;
		color: var(--text-soft);
		font-size: 14px;
	}

	.credits {
		max-width: 48em;
		margin: 0;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 24px;
	}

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

	@media (max-width: 780px) {
		.overview {
			grid-template-columns: minmax(0, 1fr);
		}

		header {
			gap: 0;
		}

		/* Phones have no room for the tabs. The button names the place and leads to all others. */
		.several {
			display: none;
		}

		.all-places {
			flex: 1;
		}

		.all-places span {
			display: block;
			overflow: hidden;
			font-size: 18px;
			font-weight: 650;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.now {
			padding-top: clamp(8px, 2.5vh, 24px);
		}

		/* Side by side, so that the curve and its hours stay on the screen. */
		.now:has(.alert) .temperature {
			font-size: clamp(132px, 23vh, 340px);
		}

		/* Next to the line above, because the row has no room left. */
		.actions > :global(.share) {
			position: absolute;
			right: 0;
			bottom: calc(100% + 8px);
			padding-inline: 11px;
		}

		.shared {
			flex-wrap: nowrap;
			gap: 8px;
		}

		.shared > * {
			gap: 7px;
			padding-inline: 11px 13px;
		}

		.shared .action {
			flex: none;
			text-transform: capitalize;
		}

		.shared .long {
			display: none;
		}
	}
</style>
