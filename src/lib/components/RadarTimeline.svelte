<script lang="ts">
	import { formatTime } from '#lib/format/format.ts';
	import { cssColour, rateColour, scalePosition } from '#lib/radar/scale.ts';
	import type { RadarFrame } from '#lib/weather/types.ts';

	/**
	 * The precipitation at the place forms the horizon of the map, like the temperature curve does
	 * for the sky. A native range input lies on top, see Horizon.svelte.
	 */
	let {
		frames,
		now,
		time,
		dark,
		utcOffsetSeconds,
		label,
		valueText,
		onchange
	}: {
		frames: RadarFrame[];
		now: number;
		time: number;
		dark: boolean;
		utcOffsetSeconds: number;
		label: string;
		valueText: string;
		onchange: (time: number) => void;
	} = $props();

	const MINUTE = 60_000;
	const HEIGHT = 160;
	const GROUND = 112;
	const PEAK = 74;
	const KNOB_RADIUS = 15;
	const LABEL_WIDTH = 64;
	const LABEL_HEIGHT = 30;
	const GRIP_WIDTH = 44;

	const id = $props.id();

	let width = $state(0);
	/** The timeline is as wide as the text, see --page-width in app.css. */
	const pageWidth = $derived(Math.min(Math.max(1180, width * 0.6), 1560));
	const padding = $derived(Math.max(24, (width - pageWidth) / 2 + Math.max(20, width * 0.04)));
	const first = $derived(frames[0].time);
	const last = $derived(frames[frames.length - 1].time);
	const share = $derived((moment: number) => (moment - first) / Math.max(last - first, 1));
	const x = $derived((moment: number) => padding + share(moment) * (width - 2 * padding));
	const y = (rate: number) => GROUND - scalePosition(rate) * PEAK;

	const profile = $derived(
		frames.map((frame) => `L${x(frame.time).toFixed(1)} ${y(frame.rate).toFixed(1)}`).join('')
	);
	const line = $derived(
		`M-2 ${y(frames[0].rate)}${profile}L${width + 2} ${y(frames[frames.length - 1].rate)}`
	);

	const knobY = $derived.by(() => {
		const next = frames.findIndex((frame) => frame.time >= time);
		if (next <= 0) return y(frames.at(next)?.rate ?? 0);
		const [from, to] = [frames[next - 1], frames[next]];
		const weight = (time - from.time) / (to.time - from.time);
		return y(from.rate) + (y(to.rate) - y(from.rate)) * weight;
	});

	const labels = $derived.by(() => {
		const spacing = (width < 620 ? 60 : 30) * MINUTE;
		const result = [];
		for (let moment = Math.ceil(first / spacing) * spacing; moment <= last; moment += spacing) {
			result.push({ x: x(moment), text: formatTime(moment, utcOffsetSeconds) });
		}
		return result;
	});

	const labelX = $derived(
		Math.min(Math.max(x(time), LABEL_WIDTH / 2 + 6), width - LABEL_WIDTH / 2 - 6) - x(time)
	);
</script>

<div class="timeline" bind:clientWidth={width} style:height="{HEIGHT}px">
	<input
		type="range"
		min={first}
		max={last}
		step={5 * MINUTE}
		value={time}
		oninput={(event) => onchange(event.currentTarget.valueAsNumber)}
		aria-label="Zeitpunkt des Radarbilds"
		aria-valuetext={valueText}
		style:left="{padding - GRIP_WIDTH / 2}px"
		style:width="{width - 2 * padding + GRIP_WIDTH}px"
		style:--grip-width="{GRIP_WIDTH}px"
	/>
	{#if width > 0}
		<svg viewBox="0 0 {width} {HEIGHT}" aria-hidden="true">
			<defs>
				<linearGradient
					id="{id}-rates"
					gradientUnits="userSpaceOnUse"
					x1={x(first)}
					x2={x(last)}
					y1="0"
					y2="0"
				>
					{#each frames as frame (frame.time)}
						<stop offset={share(frame.time)} stop-color={cssColour(rateColour(frame.rate, dark))} />
					{/each}
				</linearGradient>
			</defs>
			<path class="ground" d="{line}V{HEIGHT + 2}H-2z" />
			<path d="{line}V{GROUND}H-2z" fill="url(#{id}-rates)" />
			<path class="line" d={line} stroke="var(--cloud)" />
			<path class="line" d={line} stroke="url(#{id}-rates)" />
			{#if now > first && now < last}
				<path class="now" d="M{x(now)} {GROUND + 5}v7" />
			{/if}
			{#each labels as { x, text } (text)}
				<text class="hour" {x} y={HEIGHT - 12}>{text}</text>
			{/each}
			<g transform="translate({x(time)} {knobY})">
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
	.timeline {
		position: relative;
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
		touch-action: none;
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
		stroke-linejoin: round;
	}

	.now {
		stroke: var(--text);
		stroke-width: 2;
		stroke-linecap: round;
	}

	text {
		font-size: 14px;
		font-weight: 450;
		text-anchor: middle;
	}

	.hour {
		fill: var(--text-soft);
	}

	.pointer {
		stroke: var(--text);
		stroke-width: 1.5;
	}

	.knob {
		fill: #fff;
		filter: drop-shadow(0 2px 6px #0006);
	}

	.label {
		fill: #fff;
		filter: drop-shadow(0 2px 10px #0004);
	}

	.arrows {
		fill: none;
		stroke: #10141b;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.label-text {
		fill: #10141b;
		font-size: 15px;
		font-weight: 550;
		dominant-baseline: central;
	}

	/* The knob is white in both modes, so the ring is the dark blue of the light mode. */
	input:focus-visible + svg .knob {
		stroke: #1763c6;
		stroke-width: 4;
	}
</style>
