<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { describeAge, describeOutlook, formatAlertEvent } from '#lib/format/describe.ts';
	import { formatDay, formatDegrees, formatTime, localDate } from '#lib/format/format.ts';
	import { temperatureColor } from '#lib/format/temperature-color.ts';
	import type { Coarse } from '#lib/sky/renderer.ts';
	import { sceneFrom } from '#lib/sky/scene.ts';
	import type { PlaceWeather } from '#lib/state/overview-weather.svelte.ts';
	import { sunPosition } from '#lib/weather/sun.ts';
	import { curveShape, nextChange, sampleAt, TIMELINE_HOURS } from '#lib/weather/timeline.ts';
	import type { Place } from '#lib/weather/types.ts';
	import { axisPadding, hourMarks } from './axis.ts';
	import Icon from './Icon.svelte';
	import StripSky from './StripSky.svelte';

	/**
	 * All places at the same moment. Each one is a strip of sky that ends in its temperature curve,
	 * and below the curve the sky of the next place begins.
	 */
	let {
		places,
		weatherOf,
		now,
		hours = $bindable(),
		dark,
		paused,
		growing,
		coarse,
		onselect,
		onsearch,
		onpause,
		ontheme,
		onclose
	}: {
		places: Place[];
		weatherOf: (place: Place) => PlaceWeather;
		now: number;
		/** Hours between now and the moment that all strips show. */
		hours: number;
		dark: boolean;
		paused: boolean;
		/** Id of the place whose strip turns into the full view and back. */
		growing: string | null;
		/** Draws the strips with large pixels. */
		coarse?: Coarse;
		onselect: (place: Place) => void;
		onsearch: () => void;
		onpause: () => void;
		ontheme: () => void;
		onclose: () => void;
	} = $props();

	const HOUR = 3_600_000;
	const QUARTER = HOUR / 4;
	const STEPS = TIMELINE_HOURS * 4;
	const HEADER = 66;
	const GROUND = 128;
	/** Room for the temperature and three lines of text. With more places, the strips scroll. */
	const MIN_STRIP = 104;
	const GRIP_WIDTH = 44;
	const PILL_WIDTH = 64;

	let width = $state(0);
	let height = $state(0);

	const padding = $derived(axisPadding(width));
	const x = $derived((hour: number) => padding + (hour / TIMELINE_HOURS) * (width - 2 * padding));
	const row = $derived(Math.max(MIN_STRIP, (height - HEADER - GROUND) / places.length));
	const curveHeight = $derived(Math.min(46, row * 0.27));
	/** The knob sits on the lowest curve. If the strips scroll, it stays on the edge of the ground. */
	const scrolls = $derived(HEADER + places.length * row + GROUND > height + 1);

	/** Later moments snap to quarter hours, so that they read as round times. */
	const time = $derived(hours === 0 ? now : Math.round((now + hours * HOUR) / QUARTER) * QUARTER);
	const step = $derived(Math.round(hours * 4));
	/**
	 * The places can lie in different time zones, so the axis shows the time of the device. The
	 * formats use it when no name is given.
	 */
	const DEVICE = undefined;
	const clock = $derived(hours === 0 ? 'Jetzt' : formatTime(time, DEVICE));
	const title = $derived(
		hours === 0
			? 'Jetzt'
			: `${formatDay(localDate(time, DEVICE), localDate(now, DEVICE))}, ${clock} Uhr`
	);

	/** Everything that does not depend on the chosen moment. */
	const strips = $derived(
		places.map((place, i) => {
			const { forecast } = weatherOf(place);
			const temperatures = forecast
				? Array.from(
						{ length: STEPS + 1 },
						(_, k) => sampleAt(forecast, now + k * QUARTER).temperature
					)
				: [];
			const top = i === 0 ? 0 : HEADER + i * row - curveHeight - 4;
			const bottom = HEADER + (i + 1) * row;
			// Without a forecast, the horizon is a straight line without a colour.
			const shape = forecast ? curveShape(temperatures) : Array<number>(STEPS + 1).fill(0.5);
			const curve = shape.map((depth, k) => ({
				x: x(k / 4),
				y: bottom - curveHeight + depth * (curveHeight - 4)
			}));
			const path = (up: number) =>
				`M-2 ${curve[0].y - up}` +
				curve.map((point) => `L${point.x.toFixed(1)} ${(point.y - up).toFixed(1)}`).join('') +
				`L${width + 2} ${curve[STEPS].y - up}`;
			return {
				place,
				top,
				height: bottom - top,
				textTop: HEADER + i * row - top,
				curve,
				line: path(0),
				clip: `${path(top)}V-4H-2z`,
				colors: temperatures.filter((_, k) => k % 4 === 0).map(temperatureColor)
			};
		})
	);

	const moments = $derived(
		places.map((place) => {
			const { forecast, saved, error, alerts } = weatherOf(place);
			const alert =
				alerts?.status === 'ok'
					? alerts.alerts.find(({ expires }) => expires === null || expires > now)
					: undefined;
			const event = alert && formatAlertEvent(alert.event);
			if (!forecast) {
				const text = error ? 'Gerade nicht abrufbar' : 'Wird geladen …';
				return { temperature: '', text, note: '', event, scene: null };
			}
			const sample = sampleAt(forecast, time);
			const sun = sunPosition(time, place.latitude, place.longitude);
			const { timeZone } = forecast;
			const age = saved || error ? describeAge(forecast.current.time, now, timeZone) : '';
			// Compared at the chosen moment, because not all places change their clocks on the same day.
			const placeClock = formatTime(time, timeZone);
			const localTime = placeClock === formatTime(time, DEVICE) ? '' : `${placeClock} Uhr`;
			return {
				temperature: formatDegrees(sample.temperature),
				text: describeOutlook(
					sample.condition,
					sun.elevation > -0.833,
					nextChange(forecast, time),
					timeZone
				),
				note: [localTime, age].filter(Boolean).join(', '),
				event,
				scene: sceneFrom(sample, sun)
			};
		})
	);

	/** A failure must never look like good news. */
	const warning = $derived.by(() => {
		const all = places.map(weatherOf);
		if (all.some(({ error }) => error === 'network'))
			return 'Keine Verbindung. Du siehst die letzten Vorhersagen.';
		if (all.some(({ alerts }) => alerts?.status === 'unavailable'))
			return 'Amtliche Warnungen sind gerade nicht abrufbar.';
		if (all.some(({ alerts }) => !alerts)) return 'Amtliche Warnungen werden abgerufen …';
		return '';
	});

	const marks = $derived(
		hourMarks(now, DEVICE, width).filter(({ position }) => x(position) >= padding + 14)
	);
	const total = $derived(HEADER + places.length * row);
	const lowest = $derived(strips[strips.length - 1]);
	/** Above the ground, so that the knob follows the curve. */
	const knobY = $derived(scrolls ? 0 : lowest.curve[step].y - total);
	const pillX = $derived(
		Math.min(Math.max(x(step / 4), PILL_WIDTH / 2 + 6), width - PILL_WIDTH / 2 - 6)
	);

	const openModal: Attachment<HTMLDialogElement> = (dialog) => {
		const opener = document.activeElement;
		dialog.showModal();
		// The browser returns the focus only if the dialog is closed, not if it is removed.
		return () => {
			if (opener instanceof HTMLElement) opener.focus();
		};
	};
</script>

<dialog
	aria-label="Alle Orte im Überblick"
	{@attach openModal}
	oncancel={(event) => {
		// Closing is animated, so the page removes the dialog.
		event.preventDefault();
		onclose();
	}}
	{onclose}
>
	<!-- As high as the part of the screen that no toolbar covers. -->
	<div class="measure" bind:clientWidth={width} bind:clientHeight={height}></div>
	{#if width > 0 && height > 0}
		<header>
			<div class="page-width">
				<!-- svelte-ignore a11y_autofocus -->
				<button class="tool close" aria-label="Überblick schließen" autofocus onclick={onclose}>
					<Icon name="close" />
				</button>
				<h2>{title}</h2>
				<button class="tool" aria-label="Ort suchen" onclick={onsearch}>
					<Icon name="search" />
				</button>
				<button
					class="tool"
					aria-label={paused ? 'Bewegung starten' : 'Bewegung anhalten'}
					onclick={onpause}
				>
					<Icon name={paused ? 'play' : 'pause'} />
				</button>
				<button
					class="tool"
					aria-label={dark ? 'Helles Design' : 'Dunkles Design'}
					onclick={ontheme}
				>
					<Icon name="theme" />
				</button>
			</div>
		</header>

		<div class="strips" style:height="{total}px">
			<ul>
				{#each strips as strip, i (strip.place.id)}
					<li
						style:top="{strip.top}px"
						style:height="{strip.height}px"
						style:z-index={strips.length - i}
						style:clip-path="path('{strip.clip}')"
						style:view-transition-name={strip.place.id === growing ? 'sky' : null}
					>
						<button onclick={() => onselect(strip.place)}>
							<!-- Without a forecast, a drawn sky would look like the weather there. -->
							{#if moments[i].scene}
								<StripSky scene={moments[i].scene} index={i} {dark} {paused} {coarse} />
							{/if}
							{#if step > 0}
								<span class="moment" style:left="{x(step / 4)}px" style:top="{i ? 0 : HEADER}px"
								></span>
							{/if}
							<span
								class="text page-width"
								style:top="{strip.textTop}px"
								style:height="{row - curveHeight * 0.9}px"
								style:--row="{row}px"
							>
								<span class="temperature">{moments[i].temperature}</span>
								<span class="words">
									<span class="first">
										<span class="name">{strip.place.name}</span>
										{#if moments[i].note}<span class="note">{moments[i].note}</span>{/if}
										{#if moments[i].event}
											<span class="alert"><Icon name="warning" />{moments[i].event}</span>
										{/if}
									</span>
									<span class="outlook">{moments[i].text}</span>
								</span>
							</span>
						</button>
					</li>
				{/each}
			</ul>
			<!-- The lowest curve continues in the ground below. -->
			<svg {width} height={total + GROUND} aria-hidden="true">
				<defs>
					{#each strips as strip, i (strip.place.id)}
						<linearGradient
							id="temperatures-{i}"
							gradientUnits="userSpaceOnUse"
							x1={x(0)}
							x2={x(TIMELINE_HOURS)}
						>
							{#each strip.colors as color, hour (hour)}
								<stop offset={hour / TIMELINE_HOURS} stop-color={color} />
							{:else}
								<stop stop-color="#fff" stop-opacity="0.6" />
							{/each}
						</linearGradient>
					{/each}
					<linearGradient id="ground-depth" x2="0" y2="1">
						<stop stop-color="#fff" />
						<stop offset="0.8" stop-color="#fff" stop-opacity="0" />
					</linearGradient>
					<mask id="ground-fade">
						<path d="{lowest.line}V{total + GROUND * 0.7}H-2z" fill="url(#ground-depth)" />
					</mask>
				</defs>
				<path class="ground" d="{lowest.line}V{total + GROUND}H-2z" />
				<rect
					class="glow"
					{width}
					height={total + GROUND}
					fill="url(#temperatures-{strips.length - 1})"
					mask="url(#ground-fade)"
				/>
				{#each strips as strip, i (strip.place.id)}
					<path class="line" d={strip.line} stroke="url(#temperatures-{i})" />
					{#if scrolls || strip !== lowest}
						<circle class="dot" cx={strip.curve[step].x} cy={strip.curve[step].y} r="5" />
					{/if}
				{/each}
			</svg>
		</div>

		<div class={['axis', { scrolls }]} style:height="{GROUND}px">
			<input
				type="range"
				min="0"
				max={TIMELINE_HOURS}
				step="0.25"
				bind:value={hours}
				aria-label="Uhrzeit für alle Orte wählen"
				aria-valuetext={title}
				style:top="{-curveHeight}px"
				style:left="{padding - GRIP_WIDTH / 2}px"
				style:width="{width - 2 * padding + GRIP_WIDTH}px"
				style:--grip-width="{GRIP_WIDTH}px"
			/>
			<p role="status">{warning}</p>
			<svg {width} height={GROUND} aria-hidden="true">
				{#each marks as { label, position } (position)}
					<text class="hour" x={x(position)} y={GROUND - 22}>{label}</text>
				{/each}
				<g transform="translate({x(step / 4)} {knobY})">
					<circle class="knob" r="15" />
					<path class="arrows" d="M-3.5 -3.5L-7 0l3.5 3.5M3.5 -3.5L7 0l-3.5 3.5" />
				</g>
				<g transform="translate({pillX} {knobY + 37})">
					<rect class="pill" x={-PILL_WIDTH / 2} y="-15" width={PILL_WIDTH} height="30" rx="15" />
					<text class="pill-text">{clock}</text>
				</g>
			</svg>
		</div>
	{/if}
</dialog>

<style>
	dialog {
		width: 100vw;
		max-width: none;
		height: calc(100svh + var(--behind-toolbar));
		max-height: none;
		margin: 0;
		padding: 0;
		overflow: hidden auto;
		overscroll-behavior: contain;
		border: 0;
		background: var(--background);
		color: #fff;
	}

	:global(html:has(dialog[aria-label='Alle Orte im Überblick'])) {
		overflow: hidden;
	}

	.measure {
		position: absolute;
		inset: 0 0 auto;
		height: 100svh;
		visibility: hidden;
	}

	header {
		position: sticky;
		top: 0;
		z-index: 3;
		height: 0;
	}

	header > div {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0 12px;
		padding-top: 14px;
		pointer-events: none;
	}

	/* Bright clouds need it, and strips that scroll below the title. */
	header::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 88px;
		background: linear-gradient(#0a142899, #0a142800);
		pointer-events: none;
	}

	.tool {
		display: grid;
		flex: none;
		place-items: center;
		width: 44px;
		height: 44px;
		pointer-events: auto;
	}

	.close {
		margin-inline: -11px -8px;
	}

	h2 {
		flex: 1;
		margin: 0;
		font-size: 17px;
		font-weight: 600;
		letter-spacing: 0;
	}

	/* Between the time of the knob and the hours. */
	.axis p {
		position: absolute;
		inset: 57px 20px auto;
		margin: 0;
		color: var(--text);
		font-size: 14px;
		text-align: center;
	}

	.strips {
		position: relative;
	}

	li {
		position: absolute;
		inset-inline: 0;
		background: linear-gradient(#1f3a63, #6f8db3);
	}

	li button {
		position: absolute;
		inset: 0;
		width: 100%;
		text-align: left;
	}

	button:focus-visible {
		outline-offset: -3px;
	}

	li button:focus-visible {
		outline: 0;
	}

	li button:focus-visible .name {
		border-radius: 6px;
		outline: 2px solid #fff;
		outline-offset: 4px;
	}

	.moment {
		position: absolute;
		bottom: 0;
		width: 1.5px;
		translate: -50%;
		background: #fff7;
	}

	.text {
		position: absolute;
		inset-inline: 0;
		display: flex;
		align-items: center;
		gap: clamp(14px, 2vw, 34px);
		text-shadow: 0 1px 18px #0006;
	}

	.temperature {
		flex: none;
		width: 1.72em;
		margin-left: -0.05em;
		font-size: min(clamp(62px, 7.2vw, 104px), var(--row) * 0.56);
		font-weight: 300;
		line-height: 1;
		letter-spacing: -0.06em;
	}

	.words {
		display: grid;
		gap: 1px;
	}

	.first {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.7em;
		font-size: 15px;
	}

	.name {
		font-size: clamp(20px, 1vw + 14px, 30px);
		font-weight: 550;
		line-height: 1.2;
		letter-spacing: -0.025em;
	}

	.outlook {
		font-size: clamp(15px, 0.3vw + 14px, 18px);
		line-height: 1.35;
	}

	.alert {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: #ffd48a;
		font-weight: 600;
	}

	.alert > :global(svg) {
		width: 18px;
		height: 18px;
	}

	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.words {
			transition: translate 0.25s;
		}

		button:hover .words {
			translate: 8px 0;
		}
	}

	svg {
		overflow: visible;
		pointer-events: none;
	}

	.strips > svg {
		position: absolute;
		inset: 0;
		z-index: 1;
	}

	ul {
		position: absolute;
		inset: 0;
		z-index: 0;
	}

	.ground {
		fill: var(--background);
	}

	/* The warmth of the air above shines into the ground, as in Horizon.svelte. */
	.glow {
		opacity: 0.28;
	}

	.line {
		fill: none;
		stroke-width: 3;
	}

	.dot {
		fill: #fff;
		filter: drop-shadow(0 1px 4px #0008);
	}

	.axis {
		position: relative;
		z-index: 2;
	}

	.scrolls {
		position: sticky;
		bottom: var(--behind-toolbar);
		background: var(--background);
		box-shadow:
			0 -1px 0 var(--line),
			0 var(--behind-toolbar) 0 var(--background);
	}

	.axis svg {
		position: absolute;
		inset: 0;
	}

	input {
		position: absolute;
		bottom: 0;
		height: auto;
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

	text {
		text-anchor: middle;
	}

	.hour {
		fill: var(--text-soft);
		font-size: 14px;
		font-weight: 450;
	}

	.knob,
	.pill {
		fill: #fff;
		filter: drop-shadow(0 2px 6px #0005);
	}

	.arrows {
		fill: none;
		stroke: #10141b;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.pill-text {
		fill: #10141b;
		font-size: 15px;
		font-weight: 550;
		dominant-baseline: central;
	}

	/* The knob is white in both modes, so the ring is the dark blue of the light mode. */
	input:focus-visible ~ svg .knob {
		stroke: #1763c6;
		stroke-width: 4;
	}
</style>
