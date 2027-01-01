<script lang="ts">
	import '@fontsource/comic-relief/latin-400.css';
	import '@fontsource/comic-relief/latin-700.css';
	import type { Snippet } from 'svelte';
	import { axisPadding, hourMarks } from '#lib/components/axis.ts';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import { formatDegrees, formatNumber, localHour } from '#lib/format/format.ts';
	import { temperatureColor } from '#lib/format/temperature-color.ts';
	import { IDLE_SCENE, type Scene } from '#lib/sky/scene.ts';
	import { curveShape, sampleAt, TIMELINE_HOURS, type Sample } from '#lib/weather/timeline.ts';
	import type { AirQualityResult, Forecast, Place } from '#lib/weather/types.ts';
	import { frogMood } from './mood.ts';
	import PixelArt from './PixelArt.svelte';
	import RetroDays from './RetroDays.svelte';
	import RetroFacts from './RetroFacts.svelte';
	import RetroSky from './RetroSky.svelte';
	import { counter, dancer, frog, FROG_HEIGHT, glyph, siren } from './sprites.ts';

	/**
	 * The app as it might have looked in 1997, after its own first page. The page above it keeps the
	 * state and the dialogs, this component only shows them differently.
	 */
	let {
		places,
		place,
		forecast,
		moment,
		notice,
		notes,
		loading,
		path,
		usualPath,
		alert,
		hasRadar,
		airQuality,
		now,
		today,
		hours = $bindable(),
		heading = $bindable(),
		searchButton = $bindable(),
		favourite,
		dark,
		paused,
		still,
		covered,
		credits,
		onselect,
		onfavourite,
		onoverview,
		onsearch,
		onpause,
		ontheme,
		onradar,
		onalerts
	}: {
		places: Place[];
		place: Place | null;
		forecast: Forecast | null;
		/** The weather at the chosen moment. Null without a forecast. */
		moment: {
			time: number;
			label: string;
			shortLabel: string;
			sample: Sample;
			isDay: boolean;
			outlook: string;
			scene: Scene;
		} | null;
		/** Takes the place of the weather when there is none. */
		notice: {
			title: string;
			text: string;
			failed: boolean;
			action: string;
			run: () => void;
		} | null;
		notes: { text: string; urgent: boolean }[];
		loading: boolean;
		/** Address of the place in this look. Null if it cannot be shared. */
		path: string | null;
		/** The same place in the usual look. */
		usualPath: string;
		alert: string | null;
		hasRadar: boolean;
		airQuality: AirQualityResult | null;
		now: number;
		today: string;
		/** Hours between now and the chosen moment. */
		hours: number;
		heading: HTMLHeadingElement | undefined;
		searchButton: HTMLButtonElement | undefined;
		/** Null if the place cannot become a favourite. */
		favourite: boolean | null;
		dark: boolean;
		paused: boolean;
		/** Reduced motion. */
		still: boolean;
		/** Something lies on top of the sky. */
		covered: boolean;
		credits: Snippet;
		onselect: (place: Place) => void;
		onfavourite: () => void;
		onoverview: () => void;
		onsearch: () => void;
		onpause: () => void;
		ontheme: () => void;
		onradar: () => void;
		onalerts: () => void;
	} = $props();

	const HOUR = 3_600_000;
	const STEPS = TIMELINE_HOURS * 4;
	/** Invisible grip of the range input, as wide as the frog. */
	const GRIP_WIDTH = 78;
	const BUBBLE_WIDTH = 84;

	const NAME = 'Kochelmannwetter.com';
	/** From this letter on, the name blinks. */
	const BLINKS_FROM = 8;
	// prettier-ignore
	const RAINBOW = [
		'#f00', '#ff5a00', '#ffb400', '#ff0', '#a5ff00', '#4bff00', '#0f0', '#00ff5a', '#00ffb4', '#0ff',
		'#00b4ff', '#4b8bff', '#7b7bff', '#a56bff', '#d05aff', '#f0f', '#ff00b4', '#ff4b9b', '#ff4b6b', '#f33'
	];

	let width = $state(0);
	let height = $state(0);
	let tick = $state(0);

	const pixel = $derived(width < 620 ? 2 : width > 2100 ? 4 : 3);
	/** Distance of the warmest moment from the lower edge of the sky, and height of the curve. */
	const [curveTop, curveHeight] = $derived(width < 620 ? [150, 50] : [186, 66]);
	const padding = $derived(axisPadding(width));
	const x = $derived((hour: number) => padding + (hour / TIMELINE_HOURS) * (width - 2 * padding));

	const temperatures = $derived(
		forecast &&
			Array.from(
				{ length: STEPS + 1 },
				(_, i) => sampleAt(forecast, now + (i / 4) * HOUR).temperature
			)
	);
	const shape = $derived(temperatures && curveShape(temperatures));

	/** Value of the curve at a horizontal position. */
	function valueAt(values: number[], position: number): number {
		const step = ((position - padding) / (width - 2 * padding)) * STEPS;
		const inside = Math.min(STEPS, Math.max(0, step));
		const index = Math.min(STEPS - 1, Math.floor(inside));
		return values[index] + (values[index + 1] - values[index]) * (inside - index);
	}

	const ground = $derived(
		moment && forecast && temperatures && shape
			? {
					line: (position: number) => height - curveTop + valueAt(shape, position) * curveHeight,
					temperature: (position: number) => valueAt(temperatures, position),
					frogX: x(hours),
					mood: frogMood(moment.sample, moment.isDay, localHour(moment.time, forecast.timeZone))
				}
			: null
	);

	const marks = $derived(
		forecast
			? hourMarks(now, forecast.timeZone, width)
					.map(({ time, position, label }) => ({
						x: x(position),
						label,
						temperature: formatDegrees(sampleAt(forecast, time).temperature)
					}))
					.filter((mark) => mark.x >= padding + 14)
			: []
	);

	const bubble = $derived.by(() => {
		if (!ground) return null;
		const headgear = ground.mood.umbrella ? 17 : ground.mood.asleep ? 9 : 3;
		return {
			x: Math.min(Math.max(ground.frogX, BUBBLE_WIDTH / 2), width - BUBBLE_WIDTH / 2),
			y: ground.line(ground.frogX) - (FROG_HEIGHT + headgear) * pixel
		};
	});

	const degrees = $derived(moment ? formatDegrees(moment.sample.temperature) : '');
	/** The colours of the temperature, with a bright edge in the middle as in old word processors. */
	const face = $derived.by(() => {
		if (!moment) return '';
		const { temperature } = moment.sample;
		return `linear-gradient(#fff 14%, ${temperatureColor(temperature + 4)} 44%,
			${temperatureColor(temperature - 7)} 54%, ${temperatureColor(temperature + 9)} 60%, #fff 92%)`;
	});

	/** For siren and dancers. */
	$effect(() => {
		if (paused || covered) return;
		const timer = setInterval(() => tick++, 250);
		return () => clearInterval(timer);
	});
</script>

{#snippet back()}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page has resolved the path -->
	<a class="button back" href={usualPath}>
		<span>
			Zurück <span class="long">ins Jahr</span><span class="short">nach</span>
			{new Date().getFullYear()}
		</span>
	</a>
{/snippet}

<div class={['retro', { paused }]}>
	<main>
		<div
			class={['hero', { grounded: moment }]}
			style:view-transition-name={covered ? null : 'sky'}
			bind:clientWidth={width}
			bind:clientHeight={height}
		>
			{#if width > 0}
				{#key pixel}
					<RetroSky
						scene={moment?.scene ?? IDLE_SCENE}
						paused={paused || covered}
						{dark}
						{still}
						{pixel}
						{width}
						{height}
						{ground}
					/>
				{/key}
			{/if}
			<div class="page-width">
				<header>
					<p class="wordmark" aria-hidden="true">
						{#each NAME as letter, i (i)}<span
								class={{ blink: i >= BLINKS_FROM }}
								style:color={RAINBOW[i]}
							>
								{letter}
							</span>{/each}
					</p>
					<div class="tools">
						<button aria-label="Ort suchen" bind:this={searchButton} onclick={onsearch}>
							<PixelArt sprite={glyph('search')} />
						</button>
						{#if place && favourite !== null}
							<button
								aria-label="{place.name} als Favorit"
								aria-pressed={favourite}
								onclick={onfavourite}
							>
								<PixelArt sprite={glyph('star', favourite)} />
							</button>
						{/if}
						<button
							aria-label={paused ? 'Bewegung starten' : 'Bewegung anhalten'}
							onclick={onpause}
						>
							<PixelArt sprite={glyph(paused ? 'play' : 'pause')} />
						</button>
						<button aria-label={dark ? 'Helles Design' : 'Dunkles Design'} onclick={ontheme}>
							<PixelArt sprite={glyph(dark ? 'sun' : 'moon')} />
						</button>
						{@render back()}
					</div>
				</header>
				{#if places.length > 0}
					<nav aria-label="Orte">
						{#if places.length > 1}
							<button
								aria-label="{place ? `${place.name}, alle` : 'Alle'} Orte im Überblick"
								onclick={onoverview}
							>
								Alle
							</button>
						{/if}
						{#each places as shown (shown.id)}
							<button aria-pressed={shown.id === place?.id} onclick={() => onselect(shown)}>
								{shown.name}
							</button>
						{/each}
					</nav>
				{/if}

				<!-- Always there, because screen readers only announce changes of an existing element. -->
				<p class="visually-hidden" role="status">
					{#if place && forecast && !notice}
						Wetter in {place.name} ist geladen
					{:else if loading}
						Wetter wird geladen …
					{/if}
				</p>

				<div class={['now', { warned: alert }]}>
					{#if moment && place}
						<h1 class="visually-hidden" tabindex="-1" bind:this={heading}>
							Wetter in {place.name}
						</h1>
						<p class="when">{moment.label} in {place.name}</p>
						<!-- The copy behind the text carries the shadow, which would shine through the face. -->
						<p class="temperature" data-text={degrees}>
							<span style:background-image={face}>{degrees}</span>
						</p>
						<p class="outlook">{moment.outlook}</p>
						<p class="details">
							Gefühlt {formatDegrees(moment.sample.feelsLike)}, Wind
							{formatNumber(moment.sample.windSpeed)} km/h
						</p>
						{#if hasRadar || path || alert}
							<div class="actions">
								{#if hasRadar || path}
									<div class="plain">
										{#if hasRadar}<button onclick={onradar}>Regenradar</button>{/if}
										{#if path}{#key path}<ShareButton name={place.name} {path} />{/key}{/if}
									</div>
								{/if}
								{#if alert}
									<button class="alert" onclick={onalerts}>
										<PixelArt sprite={siren} frame={tick >> 1} />
										<span><b>Obacht!</b> {alert}</span>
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
						<div class="actions"><button onclick={notice.run}>{notice.action}</button></div>
					{:else}
						<h1 class="visually-hidden">Kochelmannwetter</h1>
						<p class="when" aria-hidden="true">{loading ? 'Lade unglaubliche Fakten …' : ''}</p>
						<noscript><p class="outlook">Diese Seite braucht JavaScript.</p></noscript>
					{/if}
				</div>
			</div>
			{#if moment && bubble}
				<div class="horizon">
					<input
						type="range"
						min="0"
						max={TIMELINE_HOURS}
						step="0.25"
						bind:value={hours}
						aria-label="Uhrzeit wählen"
						aria-valuetext="{moment.label}, {degrees}, {moment.outlook}"
						style:left="{padding - GRIP_WIDTH / 2}px"
						style:width="{width - 2 * padding + GRIP_WIDTH}px"
						style:--grip-width="{GRIP_WIDTH}px"
					/>
					{#each marks as mark (mark.x)}
						<p class="mark" style:left="{mark.x}px" aria-hidden="true">
							<b>{mark.temperature}</b>{mark.label}
						</p>
					{/each}
				</div>
				<p
					class="bubble"
					style:left="{bubble.x}px"
					style:top="{bubble.y}px"
					style:min-width="{BUBBLE_WIDTH - 16}px"
					aria-hidden="true"
				>
					{moment.shortLabel}
				</p>
			{/if}
		</div>

		<div class="ticker">
			<p>
				Als Wetter (v. althochdt.: wetar = Wind, Wehen) bezeichnet man den spürbaren, kurzfristigen
				Zustand der Atmosphäre an einem bestimmten Ort der Erdoberfläche, der unter anderem als
				Sonnenschein, Bewölkung, Regen, Wind, Hitze oder Kälte in Erscheinung tritt.
			</p>
		</div>

		{#if forecast && place}
			<div class="page-width columns">
				<RetroDays days={forecast.daily.filter(({ date }) => date >= today)} {today} />
				<RetroFacts {forecast} {place} {today} {now} {airQuality} />
			</div>
		{/if}
	</main>

	<footer class="page-width">
		<div class="dance" role="img" aria-label="Drei tanzende Frösche">
			{#each [0, 1, 2] as i (i)}<PixelArt sprite={dancer} scale={3} frame={tick + i} />{/each}
		</div>
		<p class="tape"><span>Hier wird gebaut</span></p>
		<div class="badges">
			<p class="badge window"><b>Am besten bei</b> offenem Fenster</p>
			<p class="badge cookies"><b>Keine Kekse</b> Now!</p>
			<p class="badge tested">
				<PixelArt sprite={frog} scale={1} /><span>Von Fröschen<br />geprüft</span>
			</p>
			<p class="visits">
				Besucher <PixelArt sprite={counter('?????')} label="unbekannt" /> Wir zählen nicht.
			</p>
		</div>
		{@render credits()}
		{@render back()}
	</footer>
</div>

<style>
	/*
	 * The colours of the whole page, so that dialogs and the area beyond the page have them as well.
	 * They only depend on whether this component is on the page.
	 */
	:global(:root:has(.retro)) {
		--background: light-dark(#009, #000);
		--text: #fff;
		--text-soft: light-dark(#cce, #bbb);
		--line: light-dark(#66c, #444);
		--rain: #6cf;
		--warning: #ff0;
	}

	:global(:root:has(.retro) body) {
		font-family: 'Comic Relief', 'Comic Sans MS', 'Chalkboard SE', cursive;
	}

	:global(:root:has(.retro) dialog.window) {
		border: 5px ridge #ddd;
		border-radius: 0;
		box-shadow: 10px 10px 0 #000;
	}

	:global(:root:has(.retro) dialog.window::backdrop) {
		background: #000b;
		backdrop-filter: none;
	}

	/* Both patterns are redrawn from the first page: silk behind the text, stars behind the menu. */
	.retro {
		--sheet: light-dark(#ccc, #000);
		--sheet-text: light-dark(#000, #fff);
		--sheet-key: light-dark(#009, #6f6);
		--sheet-rain: light-dark(#00c, #6cf);
		--stripe: light-dark(#fff, #003);
		--outline: 2px 2px 0 #000, 1px 1px 0 #000, 0 0 4px #000;
		overflow: clip;
		background: var(--background) url('./silk.png') 0 0 / 256px;
		color: #ff0;
		font-size: 17px;
		image-rendering: pixelated;
	}

	:global(:root[data-theme='dark']) .retro {
		background-image: url('./stars.png');
		background-size: 320px;
	}

	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .retro {
			background-image: url('./stars.png');
			background-size: 320px;
		}
	}

	p {
		margin: 0;
	}

	.hero {
		position: relative;
		isolation: isolate;
		min-height: var(--sky-height);
		overflow: hidden;
		color: #fff;
	}

	/* Room for the curve, the frog with its umbrella and the time above it. */
	.grounded {
		padding-bottom: 345px;
	}

	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding-top: 16px;
	}

	.wordmark {
		font-size: clamp(27px, 3.4vw, 50px);
		font-weight: 700;
		line-height: 1.1;
		letter-spacing: 0.05em;
		white-space: nowrap;
		text-shadow:
			2px 2px 0 #000,
			-1px -1px 0 #000,
			1px -1px 0 #000,
			-1px 1px 0 #000;
	}

	.tools,
	nav {
		display: flex;
		gap: 8px;
	}

	nav {
		margin-top: 14px;
		overflow-x: auto;
		scrollbar-width: none;
	}

	button,
	.button,
	.plain > :global(.share) {
		display: inline-flex;
		flex: none;
		justify-content: center;
		align-items: center;
		gap: 8px;
		min-width: 44px;
		min-height: 44px;
		padding: 4px 12px;
		border: 3px outset #eee;
		background: #ccc;
		color: #000;
		font-size: 17px;
		font-weight: 700;
		line-height: 1.2;
		text-align: left;
		text-decoration: none;
		text-shadow: none;
		white-space: nowrap;
	}

	.tools button {
		padding: 4px;
	}

	button:active,
	button[aria-pressed='true'] {
		border-style: inset;
		background: #fff;
	}

	nav button[aria-pressed='true'] {
		color: #00c;
	}

	.back {
		border-color: #ff9;
		background: #ff0;
	}

	.short {
		display: none;
	}

	.retro :global(:focus-visible) {
		border-radius: 0;
		outline: 2px dashed #ff0;
		outline-offset: 2px;
	}

	nav button:focus-visible {
		outline-color: #00c;
		outline-offset: -7px;
	}

	.now {
		padding-top: clamp(10px, 3vh, 56px);
		text-shadow: var(--outline);
	}

	.when {
		font-size: 20px;
		font-weight: 700;
	}

	.temperature {
		position: relative;
		width: max-content;
		margin: 0 0 6px -0.03em;
		font-size: clamp(120px, 23vh, 300px);
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.05em;
		text-shadow: none;
	}

	.warned .temperature {
		font-size: clamp(104px, 18vh, 300px);
	}

	/* Lettering like in old word processors, with a side of ten shadows. */
	.temperature::before {
		content: attr(data-text) / '';
		position: absolute;
		inset: 0;
		color: #003;
		text-shadow:
			0.008em 0.008em #006,
			0.016em 0.016em #006,
			0.024em 0.024em #006,
			0.032em 0.032em #006,
			0.04em 0.04em #006,
			0.048em 0.048em #006,
			0.056em 0.056em #006,
			0.064em 0.064em #003,
			0.072em 0.072em #003,
			0.08em 0.08em #003;
	}

	.temperature span {
		position: relative;
		padding-right: 0.1em;
		background-clip: text;
		-webkit-text-stroke: 0.012em #003;
		color: transparent;
	}

	.outlook {
		max-width: 17em;
		margin: 0;
		font-size: clamp(25px, 1.2vw + 18px, 44px);
		font-weight: 700;
		line-height: 1.15;
		text-wrap: balance;
	}

	.details {
		max-width: 34em;
		margin-top: 6px;
		font-size: 19px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 14px;
	}

	.plain {
		display: flex;
		gap: 10px;
	}

	.actions .alert {
		flex: 0 1 auto;
		gap: 12px;
		padding: 0 14px 0 6px;
		border: 3px solid #f00;
		background: #ff0;
		font-weight: 400;
		white-space: normal;
	}

	.horizon {
		position: absolute;
		inset: auto 0 0;
		height: 220px;
	}

	input {
		position: absolute;
		inset-block: -40px 0;
		height: 260px;
		margin: 0;
		opacity: 0;
		cursor: ew-resize;
		touch-action: pan-y;
		appearance: none;
	}

	/* The grip covers the full height, because some browsers only react to the grip itself. */
	input::-webkit-slider-runnable-track {
		height: 100%;
	}

	input::-webkit-slider-thumb {
		width: var(--grip-width);
		height: 100%;
		appearance: none;
	}

	input::-moz-range-thumb {
		width: var(--grip-width);
		height: 100%;
		border: 0;
	}

	.mark {
		position: absolute;
		bottom: 8px;
		translate: -50%;
		color: #ff0;
		font-size: 15px;
		line-height: 1.3;
		text-align: center;
		text-shadow: var(--outline);
		pointer-events: none;
	}

	.mark b {
		display: block;
		color: #fff;
		font-size: 18px;
	}

	.bubble {
		position: absolute;
		padding: 3px 8px;
		border: 2px solid #000;
		background: #ffc;
		color: #000;
		font-weight: 700;
		text-align: center;
		translate: -50% -100%;
		pointer-events: none;
	}

	.bubble::after {
		content: '';
		position: absolute;
		top: 100%;
		left: calc(50% - 7px);
		border: 7px solid transparent;
		border-top-color: #000;
		border-bottom: 0;
	}

	.horizon:has(input:focus-visible) + .bubble {
		outline: 3px dashed #ff0;
		outline-offset: 2px;
	}

	.ticker {
		container-type: inline-size;
		overflow: hidden;
		border-block: 3px ridge #ccc;
		background: #000;
		color: #3f3;
	}

	.ticker p {
		padding: 8px var(--page-padding);
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
		gap: clamp(28px, 4vw, 64px);
		/* The first heading starts below the screen, not behind the toolbar. */
		padding-block: max(40px, var(--behind-toolbar)) 20px;
		text-shadow: var(--outline);
	}

	.columns :global(h2) {
		margin-bottom: 14px;
		font-size: 30px;
		font-weight: 700;
		letter-spacing: 0;
		text-shadow: 3px 3px 0 #000;
	}

	.columns :global(table) {
		width: 100%;
		border: 5px ridge #ddd;
		border-spacing: 0;
		background: var(--sheet);
		color: var(--sheet-text);
		text-shadow: none;
	}

	.columns :global(tbody tr:nth-child(even)) {
		background: var(--stripe);
	}

	:global(:where(.retro .columns) :is(tbody th, td)) {
		height: 52px;
		padding: 2px 8px;
		font-weight: 400;
		text-align: left;
	}

	:global(:where(.retro .columns) tbody th) {
		padding-left: 14px;
		color: var(--sheet-key);
		font-weight: 700;
	}

	footer {
		padding-block: 24px 40px;
		color: #fff;
		text-shadow: var(--outline);
	}

	.dance {
		display: flex;
		justify-content: center;
		gap: 28px;
		padding-bottom: 36px;
	}

	.tape {
		display: grid;
		place-items: center;
		height: 44px;
		background: repeating-linear-gradient(135deg, #ff0 0 18px, #000 18px 36px);
		text-shadow: none;
	}

	.tape span {
		padding: 2px 18px;
		border: 2px solid #000;
		background: #ff0;
		color: #000;
		font-weight: 700;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		margin-block: 24px 20px;
	}

	.badge {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 0 8px;
		min-height: 48px;
		padding: 4px 12px;
		border: 3px outset #ddd;
		font-size: 14px;
		line-height: 1.15;
		text-shadow: none;
	}

	.window,
	.cookies {
		flex-direction: column;
	}

	.window {
		background: #069;
	}

	.cookies {
		background: #000;
		color: #f39;
	}

	.cookies b {
		color: #fff;
	}

	.tested {
		background: #ffc;
		color: #030;
	}

	.visits {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	footer > .back {
		margin-top: 20px;
	}

	@media (prefers-reduced-motion: no-preference) {
		.ticker p {
			width: max-content;
			padding: 8px 0 8px 100cqw;
			animation: ticker 48s linear infinite;
		}

		.paused .ticker p {
			animation-play-state: paused;
		}

		/* Blinks a few times and then keeps still, so that it stays a joke. */
		.blink {
			animation: blink 1s step-end 4;
		}

		@keyframes ticker {
			to {
				transform: translateX(-100%);
			}
		}

		@keyframes blink {
			50% {
				visibility: hidden;
			}
		}
	}

	@media (max-width: 780px) {
		.grounded {
			padding-bottom: 250px;
		}

		header {
			flex-wrap: wrap;
			gap: 8px;
			padding-top: 12px;
		}

		.wordmark {
			width: 100%;
			font-size: clamp(22px, 7.4vw, 50px);
			letter-spacing: 0.02em;
		}

		.tools {
			flex-wrap: wrap;
			gap: 6px;
			width: 100%;
		}

		.tools .back {
			flex: 1 0 auto;
			padding-inline: 4px;
			font-size: 15px;
		}

		.long {
			display: none;
		}

		.short {
			display: inline;
		}

		nav {
			margin: 8px calc(-1 * var(--page-padding)) 0;
			padding-inline: var(--page-padding);
		}

		.when {
			font-size: 18px;
			line-height: 1.3;
		}

		.temperature {
			font-size: clamp(88px, 15vh, 160px);
		}

		.warned .temperature {
			font-size: clamp(72px, 11vh, 160px);
		}

		.outlook {
			font-size: 23px;
		}

		.details {
			margin-top: 2px;
			font-size: 17px;
		}

		.actions {
			margin-top: 8px;
		}

		/*
		 * The buttons sit beside the temperature, so that the curve and its hours stay on the screen.
		 * The line above keeps the full width, because a long time and place need it.
		 */
		.now:has(.plain) {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.now > :global(*),
		.actions .alert {
			grid-column: 1 / -1;
		}

		.now .temperature {
			grid-area: 2 / 1;
		}

		.actions:has(.plain) {
			display: contents;
		}

		.plain {
			grid-area: 2 / 2;
			flex-direction: column;
			align-items: end;
			gap: 4px;
		}

		.actions .alert {
			margin-top: 4px;
			font-size: 16px;
		}

		.columns {
			grid-template-columns: minmax(0, 1fr);
		}

		.columns :global(h2) {
			font-size: 26px;
		}

		:global(:where(.retro .columns) :is(tbody th, td)) {
			padding-inline: 5px;
		}

		:global(:where(.retro .columns) tbody th) {
			padding-left: 8px;
		}

		.dance {
			gap: 8px;
		}
	}

	/* Keeps all buttons in one row on small phones. */
	@media (max-width: 389px) {
		.tools .back {
			font-size: 13px;
		}
	}
</style>
