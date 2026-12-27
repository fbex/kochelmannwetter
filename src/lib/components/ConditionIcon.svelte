<script lang="ts">
	import { describeCondition } from '#lib/format/describe.ts';
	import { isRain, isSnow } from '#lib/weather/conditions.ts';
	import type { Condition } from '#lib/weather/types.ts';

	let { condition }: { condition: Condition } = $props();

	const CLOUD = 'M7 16.5h10a3.8 3.8 0 0 0 .5-7.55A5.3 5.3 0 0 0 7.2 9.3 3.6 3.6 0 0 0 7 16.5z';
</script>

<svg viewBox="0 0 24 24" role="img" aria-label={describeCondition(condition)}>
	{#if condition === 'clear'}
		<circle cx="12" cy="12" r="4" />
		<path
			d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"
		/>
	{:else if condition === 'mostly-clear' || condition === 'partly-cloudy'}
		<path d="M8 6.2A4 4 0 0 1 15 5M4 10l-1.5-.3M6 5.5L5 4.3M11 3V1.6" />
		<path d={CLOUD} transform="translate(1 2.5)" />
	{:else if condition === 'overcast'}
		<path d={CLOUD} />
	{:else if condition === 'fog'}
		<path d="M4 8h13M7 12h13M4 16h12" />
	{:else}
		<path d={CLOUD} transform="translate(0 -2)" />
		{#if condition === 'thunderstorm'}
			<path class="lightning" d="M13 13.5l-3 4h4l-2.5 4.5" />
		{:else if isSnow(condition)}
			<path class="snow" d="M8.5 18.5h0M12.5 21h0M16.5 18.5h0" />
		{:else if isRain(condition)}
			<path class="rain" d="M9 18l-1 3M13 18l-1 3M17 18l-1 3" />
		{/if}
	{/if}
</svg>

<style>
	svg {
		flex: none;
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.rain,
	.snow {
		stroke: var(--rain);
	}

	.snow {
		stroke-width: 2.6;
	}

	.lightning {
		stroke: var(--warning);
	}
</style>
