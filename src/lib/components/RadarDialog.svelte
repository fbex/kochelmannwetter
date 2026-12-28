<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { MediaQuery } from 'svelte/reactivity';
	import { describeRadarOutlook, describeRate } from '#lib/format/describe.ts';
	import { formatTime } from '#lib/format/format.ts';
	import type { RadarMap } from '#lib/radar/map.ts';
	import { cssColour, rateColour, scalePosition } from '#lib/radar/scale.ts';
	import { RadarImages } from '#lib/state/radar.svelte.ts';
	import { frameIndexAt, outdatedSince, radarOutlook } from '#lib/weather/radar.ts';
	import type { Place } from '#lib/weather/types.ts';
	import Icon from './Icon.svelte';
	import RadarTimeline from './RadarTimeline.svelte';

	let {
		place,
		now,
		dark,
		utcOffsetSeconds,
		onclose
	}: {
		place: Place;
		now: number;
		dark: boolean;
		utcOffsetSeconds: number;
		onclose: () => void;
	} = $props();

	/** Minutes of weather per second of playback. */
	const SPEED = 20;
	/** Milliseconds that the last image stays before the playback starts again. */
	const REST = 900;
	const MINUTE = 60_000;
	const LEGEND = [0.12, 0.3, 0.5, 1, 2.5, 5, 10, 25, 60, 100];
	const LEGEND_LABELS = [
		{ text: 'leicht', from: 0.2, to: 2.5 },
		{ text: 'mäßig', from: 2.5, to: 10 },
		{ text: 'stark', from: 10, to: 100 }
	];

	const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)', false);
	// The dialog is rendered anew for every place.
	// svelte-ignore state_referenced_locally
	const images = new RadarImages(place);

	/** The chosen moment, null follows the clock. */
	let chosen = $state<number | null>(null);
	let playing = $state(false);
	let map = $state.raw<RadarMap | null>(null);
	/** Counts the attempts to load the map. */
	let attempt = $state(0);
	let mapFailed = $state(false);
	let basemapFailed = $state(false);

	const radar = $derived(images.result?.status === 'ok' ? images.result.radar : null);
	const time = $derived.by(() => {
		if (!radar) return 0;
		const { frames } = radar;
		if (chosen === null) return frames[frameIndexAt(frames, now)].time;
		return Math.min(Math.max(chosen, frames[0].time), frames[frames.length - 1].time);
	});
	const frame = $derived(radar?.frames[frameIndexAt(radar.frames, time)]);
	const outdated = $derived(radar ? outdatedSince(radar.frames, now) : null);
	const clock = $derived((moment: number) => formatTime(moment, utcOffsetSeconds));

	const headline = $derived.by(() => {
		if (radar && outdated !== null) return `Letztes Radarbild von ${clock(outdated)} Uhr`;
		if (radar) return describeRadarOutlook(radarOutlook(radar.frames, now), utcOffsetSeconds);
		if (!images.result) return 'Radar wird geladen …';
		if (images.result.status === 'not-covered') return 'Hier misst das Radar nicht';
		return 'Das Radar ist gerade nicht abrufbar';
	});
	const details = $derived(
		frame &&
			`${clock(frame.time)} Uhr, ${frame.forecast ? 'Vorhersage' : 'gemessen'}: ${describeRate(frame.rate)}`
	);

	onMount(() => {
		void images.load();
		const timer = setInterval(() => {
			if (!document.hidden) images.refresh();
		}, MINUTE);
		window.addEventListener('online', retry);
		return () => {
			clearInterval(timer);
			window.removeEventListener('online', retry);
			images.cancel();
		};
	});

	function retry() {
		void images.load();
		if (mapFailed) attempt++;
	}

	const openModal: Attachment<HTMLDialogElement> = (dialog) => {
		const opener = document.activeElement;
		dialog.showModal();
		// The browser returns the focus only if the dialog is closed, not if it is removed.
		return () => {
			if (opener instanceof HTMLElement) opener.focus();
		};
	};

	const drawMap: Attachment<HTMLElement> = (container) => {
		const options = { container, place, dark, label: `Karte um ${place.name}` };
		let removed = false;
		let created: RadarMap | null = null;
		mapFailed = basemapFailed = false;
		import('#lib/radar/map.ts')
			.then(({ RadarMap }) => {
				if (removed) return;
				map = created = new RadarMap({ ...options, onbasemaperror: () => (basemapFailed = true) });
			})
			.catch((error: unknown) => {
				console.error(error);
				if (!removed) mapFailed = true;
			});
		return () => {
			removed = true;
			map = null;
			created?.destroy();
		};
	};

	$effect(() => map?.show(radar, time));

	$effect(() => {
		if (!playing || !radar) return;
		const start = radar.frames[0].time;
		const end = radar.frames[radar.frames.length - 1].time;
		let previous = performance.now();
		// Follows the loop from here on, not the moment that the loop itself changes.
		const from = untrack(() => time);
		let position = from >= end ? start : from;
		let rested = 0;
		let request = requestAnimationFrame(function step(timestamp) {
			const elapsed = Math.max(timestamp - previous, 0);
			previous = timestamp;
			if (position < end) {
				position = Math.min(position + elapsed * SPEED * 60, end);
				rested = 0;
			} else if ((rested += elapsed) > REST) {
				position = start;
			}
			// With reduced motion, the images change without flowing into each other.
			chosen = reducedMotion.current ? position - ((position - start) % (5 * MINUTE)) : position;
			request = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(request);
	});

	function togglePlayback() {
		playing = !playing;
		// Stops on a real image instead of between two.
		if (!playing && frame) chosen = frame.time;
	}
</script>

<dialog class="radar" aria-label="Regenradar für {place.name}" {@attach openModal} {onclose}>
	{#key attempt}
		<div class="map" {@attach drawMap}></div>
	{/key}

	<header class="page-width">
		<div class="statement">
			<h2 aria-live="polite">{headline}</h2>
			{#if details}
				<p>{details}</p>
			{:else if images.result?.status === 'unavailable'}
				<p>Ob es regnet, lässt sich deshalb hier nicht sagen.</p>
				<button class="retry" onclick={retry}>Noch einmal versuchen</button>
			{/if}
			{#if mapFailed}
				<p>Die Karte lässt sich gerade nicht anzeigen.</p>
			{:else if basemapFailed}
				<p>Die Landkarte lädt nicht vollständig.</p>
			{/if}
		</div>
		<!-- svelte-ignore a11y_autofocus -->
		<button class="round" aria-label="Radar schließen" autofocus onclick={onclose}>
			<Icon name="close" />
		</button>
	</header>

	{#if map}
		<div class="controls page-width">
			<button class="round" aria-label="Vergrößern" onclick={() => map?.zoom(1)}>
				<Icon name="plus" />
			</button>
			<button class="round" aria-label="Verkleinern" onclick={() => map?.zoom(-1)}>
				<Icon name="minus" />
			</button>
			<button
				class="round"
				aria-label="Karte auf {place.name} zentrieren"
				onclick={() => map?.centre()}
			>
				<Icon name="location" />
			</button>
		</div>
	{/if}

	<div class="bottom">
		{#if radar}
			<RadarTimeline
				frames={radar.frames}
				{now}
				{time}
				{dark}
				{utcOffsetSeconds}
				label={chosen === null ? 'Jetzt' : clock(frame?.time ?? time)}
				valueText={details ?? ''}
				onchange={(moment: number) => {
					playing = false;
					chosen = moment;
				}}
			/>
		{/if}
		<div class="ground">
			<div class="page-width row">
				{#if radar}
					<button class="play" onclick={togglePlayback}>
						<Icon name={playing ? 'pause' : 'play'} />
						{playing ? 'Anhalten' : 'Abspielen'}
					</button>
					<div class="legend">
						<div
							class="scale"
							style:background="linear-gradient(90deg, {LEGEND.map(
								(rate) => `${cssColour(rateColour(rate, dark))} ${scalePosition(rate) * 100}%`
							).join(', ')})"
						></div>
						{#each LEGEND_LABELS as { text, from, to } (text)}
							<span style:left="{(scalePosition(from) + scalePosition(to)) * 50}%">{text}</span>
						{/each}
					</div>
				{/if}
				<p class="credits">
					Radar: <a href="https://www.dwd.de/">Deutscher Wetterdienst</a> über
					<a href="https://brightsky.dev/">Bright Sky</a>, bearbeitet. Karte:
					<a href="https://openfreemap.org/">OpenFreeMap</a>
					<a href="https://www.openmaptiles.org/">© OpenMapTiles</a>, Daten von
					<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. Diese Dienste
					erhalten deine IP-Adresse. Das Radar deckt nur Deutschland und grenznahe Gebiete ab.
				</p>
			</div>
		</div>
	</div>
</dialog>

<style>
	/* The radar covers the sky, so the sky must not continue behind the status bar. See app.css. */
	:global(body:has(.radar)) {
		animation: none;
	}

	dialog {
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--background);
		color: var(--text);
	}

	dialog[open] {
		display: flex;
		flex-direction: column;
	}

	.map {
		position: absolute;
		inset: 0;
	}

	/* MapLibre sets "relative" on its container, which has no height of its own here. */
	.map:global(.maplibregl-map) {
		position: absolute;
		font: inherit;
	}

	.map :global(.maplibregl-canvas:focus-visible) {
		outline: 3px solid var(--rain);
		outline-offset: -3px;
	}

	/* Only the buttons catch the pointer, everything else belongs to the map. */
	header,
	.controls,
	.bottom {
		position: relative;
		width: 100%;
		pointer-events: none;
	}

	header :is(button, a),
	.controls button,
	.bottom > :global(*) {
		pointer-events: auto;
	}

	header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 16px;
		padding-top: 14px;
		isolation: isolate;
	}

	/* The map continues below the text, so its colour has to carry the letters. */
	header::before {
		content: '';
		position: absolute;
		inset: 0 calc(50% - 50vw) -56px;
		z-index: -1;
		background: linear-gradient(var(--background) 50%, transparent);
		opacity: 0.96;
	}

	.statement {
		padding-top: 6px;
	}

	h2 {
		max-width: 15em;
		margin: 0;
		font-size: clamp(26px, 1.4vw + 20px, 52px);
		font-weight: 500;
		line-height: 1.12;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}

	p {
		margin: 6px 0 0;
		font-size: 17px;
	}

	.retry {
		min-height: 44px;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 4px;
	}

	.round {
		display: grid;
		flex: none;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: var(--background);
		box-shadow: inset 0 0 0 1px var(--line);
	}

	.controls {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 8px;
		margin-block: auto 0;
	}

	.bottom {
		margin-top: 0;
	}

	.ground {
		background: var(--background);
	}

	.row {
		display: flex;
		align-items: center;
		gap: 12px clamp(20px, 4vw, 48px);
		padding-block: 4px max(16px, env(safe-area-inset-bottom));
	}

	.play {
		display: flex;
		flex: none;
		align-items: center;
		gap: 8px;
		min-width: 128px;
		min-height: 44px;
		font-weight: 600;
	}

	.legend {
		position: relative;
		flex: 0 0 200px;
		height: 32px;
		color: var(--text-soft);
		font-size: 14px;
	}

	.scale {
		height: 6px;
		border-radius: 3px;
	}

	.legend span {
		position: absolute;
		top: 9px;
		translate: -50%;
	}

	.credits {
		flex: 1;
		margin: 0;
		color: var(--text-soft);
		font-size: 13px;
		text-wrap: pretty;
		line-height: 1.4;
	}

	@media (max-width: 780px) {
		.row {
			flex-wrap: wrap;
		}

		.legend {
			flex: 1 1 160px;
		}

		.credits {
			flex-basis: 100%;
		}
	}
</style>
