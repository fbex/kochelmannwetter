<script lang="ts">
	import { formatDegrees, localHour } from '#lib/format/format.ts';
	import { temperatureColor } from '#lib/format/temperature-color.ts';
	import { isSnow, isWet } from '#lib/weather/conditions.ts';
	import { sampleAt, TIMELINE_HOURS } from '#lib/weather/timeline.ts';
	import type { Forecast } from '#lib/weather/types.ts';

	/**
	 * The temperature curve of the next 24 hours forms the horizon of the sky.
	 * A native range input lies on top, so dragging, keyboard and screen readers just work.
	 */
	let {
		forecast,
		start,
		hours = $bindable(),
		label,
		valueText
	}: {
		forecast: Forecast;
		start: number;
		hours: number;
		label: string;
		valueText: string;
	} = $props();

	const HOUR = 3_600_000;
	const HEIGHT = 220;
	const CURVE_TOP = 42;
	const CURVE_HEIGHT = 62;
	const KNOB_RADIUS = 15;
	const LABEL_WIDTH = 64;
	const LABEL_HEIGHT = 30;
	/** Invisible grip of the range input, wide enough for a finger. */
	const GRIP_WIDTH = 44;
	const STEPS = TIMELINE_HOURS * 4;

	let width = $state(0);
	/** The curve is as wide as the text, see --page-width in app.css. */
	const pageWidth = $derived(Math.min(Math.max(1180, width * 0.6), 1560));
	const padding = $derived(Math.max(24, (width - pageWidth) / 2 + Math.max(20, width * 0.04)));
	const x = $derived((hour: number) => padding + (hour / TIMELINE_HOURS) * (width - 2 * padding));

	const samples = $derived(
		Array.from({ length: STEPS + 1 }, (_, i) => sampleAt(forecast, start + (i / 4) * HOUR))
	);

	const curve = $derived.by(() => {
		const temperatures = samples.map(({ temperature }) => temperature);
		const highest = Math.max(...temperatures);
		const range = Math.max(highest - Math.min(...temperatures), 4);
		return temperatures.map((_, i) => {
			// Average over two hours, a horizon has no corners.
			const near = temperatures.slice(Math.max(0, i - 4), i + 5);
			const mean = near.reduce((sum, value) => sum + value, 0) / near.length;
			return { x: x(i / 4), y: CURVE_TOP + ((highest - mean) / range) * CURVE_HEIGHT };
		});
	});

	const line = $derived(
		`M-2 ${curve[0].y}` +
			curve.map((point) => `L${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join('') +
			`L${width + 2} ${curve[STEPS].y}`
	);

	/** Colours of the temperatures along the curve. */
	const colors = $derived(
		samples
			.filter((_, i) => i % 4 === 0)
			.map(({ temperature }, i) => ({
				offset: i / TIMELINE_HOURS,
				color: temperatureColor(temperature)
			}))
	);

	const precipitation = $derived(
		samples.flatMap(({ condition, precipitation: rate }, i) => {
			if (!isWet(condition) || rate <= 0) return [];
			const strength = 1 - Math.exp(-rate / 1.6);
			return [{ ...curve[i], strength, snow: isSnow(condition) }];
		})
	);

	/** Labels sit on full local hours, less densely on narrow screens. */
	const labels = $derived.by(() => {
		const spacing = width < 620 ? 4 : 2;
		const offset = forecast.utcOffsetSeconds * 1000;
		const first = Math.ceil((start + offset) / (spacing * HOUR)) * spacing * HOUR - offset;
		const result = [];
		for (let time = first; time <= start + TIMELINE_HOURS * HOUR; time += spacing * HOUR) {
			const position = x((time - start) / HOUR);
			if (position < padding + 14) continue;
			result.push({
				x: position,
				hour: String(localHour(time, forecast.utcOffsetSeconds)).padStart(2, '0'),
				temperature: formatDegrees(sampleAt(forecast, time).temperature)
			});
		}
		return result;
	});

	const knob = $derived(curve[Math.round(hours * 4)]);
	/** Keeps the label inside the page at both ends of the curve. */
	const labelX = $derived(
		Math.min(Math.max(knob.x, LABEL_WIDTH / 2 + 6), width - LABEL_WIDTH / 2 - 6) - knob.x
	);
</script>

<div class="horizon" bind:clientWidth={width} style:height="{HEIGHT}px">
	<input
		type="range"
		min="0"
		max={TIMELINE_HOURS}
		step="0.25"
		bind:value={hours}
		aria-label="Uhrzeit wählen"
		aria-valuetext={valueText}
		style:left="{padding - GRIP_WIDTH / 2}px"
		style:width="{width - 2 * padding + GRIP_WIDTH}px"
		style:--grip-width="{GRIP_WIDTH}px"
	/>
	{#if width > 0}
		<svg viewBox="0 0 {width} {HEIGHT}" aria-hidden="true">
			<defs>
				<linearGradient
					id="temperatures"
					gradientUnits="userSpaceOnUse"
					x1={x(0)}
					x2={x(TIMELINE_HOURS)}
				>
					{#each colors as { offset, color } (offset)}
						<stop {offset} stop-color={color} />
					{/each}
				</linearGradient>
				<linearGradient id="depth" x2="0" y2="1">
					<stop stop-color="#fff" />
					<stop offset="0.75" stop-color="#fff" stop-opacity="0" />
				</linearGradient>
				<mask id="fade">
					<path d="{line}V{HEIGHT + 2}H-2z" fill="url(#depth)" />
				</mask>
			</defs>
			<path class="ground" d="{line}V{HEIGHT + 2}H-2z" />
			<rect class="glow" {width} height={HEIGHT} fill="url(#temperatures)" mask="url(#fade)" />
			<path class="line" d={line} stroke="url(#temperatures)" />
			{#each precipitation as bar (bar.x)}
				<path
					class={['precipitation', { snow: bar.snow }]}
					d="M{bar.x} {bar.y + 12}v{3 + bar.strength * 34}"
					opacity={0.45 + bar.strength * 0.5}
				/>
			{/each}
			{#each labels as label (label.hour)}
				<text x={label.x} y={HEIGHT - 37}>{label.temperature}</text>
				<text class="hour" x={label.x} y={HEIGHT - 16}>{label.hour}</text>
			{/each}
			<g transform="translate({knob.x} {knob.y})">
				<path class="pointer" d="M0 -26V0" />
				<circle class="knob" r={KNOB_RADIUS} />
				<path class="arrows" d="M-3.5 -3.5L-7 0l3.5 3.5M3.5 -3.5L7 0l-3.5 3.5" />
				<rect
					class="label"
					x={labelX - LABEL_WIDTH / 2}
					y={-24 - LABEL_HEIGHT}
					width={LABEL_WIDTH}
					height={LABEL_HEIGHT}
					rx={LABEL_HEIGHT / 2}
				/>
				<text class="label-text" x={labelX} y={-24 - LABEL_HEIGHT / 2}>{label}</text>
			</g>
		</svg>
	{/if}
</div>

<style>
	.horizon {
		position: absolute;
		inset: auto 0 -1px;
	}

	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		/* The drawing lies on top of the input and must not catch the pointer. */
		pointer-events: none;
	}

	input {
		position: absolute;
		inset-block: 0;
		height: 100%;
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

	.ground {
		fill: var(--background);
	}

	.line {
		fill: none;
		stroke-width: 3.5;
	}

	/* The warmth of the air above shines into the ground. */
	.glow {
		opacity: 0.28;
	}

	.precipitation {
		stroke: var(--rain);
		stroke-width: 3;
		stroke-linecap: round;
	}

	.precipitation.snow {
		stroke-dasharray: 0 7;
	}

	text {
		fill: var(--text);
		font-size: 16px;
		font-weight: 550;
		text-anchor: middle;
	}

	.hour {
		fill: var(--text-soft);
		font-size: 14px;
		font-weight: 450;
	}

	.pointer {
		stroke: #fff;
		stroke-width: 1.5;
	}

	.knob {
		fill: #fff;
		filter: drop-shadow(0 2px 6px #0006);
	}

	.arrows {
		fill: none;
		stroke: #10141b;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.label {
		fill: #fff;
		filter: drop-shadow(0 2px 10px #0004);
	}

	.label-text {
		fill: #10141b;
		font-size: 15px;
		dominant-baseline: central;
	}

	/* The knob is white in both modes, so the ring is the dark blue of the light mode. */
	input:focus-visible + svg .knob {
		stroke: #1763c6;
		stroke-width: 4;
	}
</style>
