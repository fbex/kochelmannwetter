<script lang="ts">
	import { describeCondition } from '#lib/format/describe.ts';
	import { isRain, isSnow } from '#lib/weather/conditions.ts';
	import type { Condition } from '#lib/weather/types.ts';

	let { condition }: { condition: Condition } = $props();

	const CLOUD = 'M9.2 21.5a5 5 0 0 1-.6-9.96A7.2 7.2 0 0 1 22.3 12.6a4.5 4.5 0 0 1-.6 8.9z';
	const wet = $derived(condition === 'thunderstorm' || isRain(condition) || isSnow(condition));
	/** Heavier weather has a darker cloud and more drops. */
	const heavy = $derived(['heavy-rain', 'heavy-snow', 'thunderstorm'].includes(condition));
	const light = $derived(['drizzle', 'light-rain', 'light-snow'].includes(condition));
	const columns = $derived(light ? [12, 18] : [9.5, 15, 20.5]);
</script>

<svg viewBox="0 0 30 30" role="img" aria-label={describeCondition(condition)}>
	{#if condition === 'clear'}
		<circle class="sun" cx="15" cy="15" r="6.2" />
		<path
			class="rays"
			d="M15 2.5v2.6M15 24.9v2.6M2.5 15h2.6M24.9 15h2.6M6.2 6.2L8 8M22 22l1.8 1.8M23.8 6.2L22 8M8 22l-1.8 1.8"
		/>
	{:else if condition === 'mostly-clear'}
		<circle class="sun" cx="13.5" cy="13" r="8" />
		<path class="cloud" d={CLOUD} transform="translate(11.5 11.5) scale(.68)" />
	{:else if condition === 'partly-cloudy'}
		<circle class="sun" cx="20" cy="10.5" r="6" />
		<path class="cloud" d={CLOUD} transform="translate(-1.5 3)" />
	{:else if condition === 'fog'}
		<path class="mist" d="M6 9.5h15M9.5 15H25M5 20.5h14" />
	{:else}
		<path class={['cloud', { heavy }]} d={CLOUD} transform="translate(0 {wet ? -3.5 : 1})" />
		{#if condition === 'thunderstorm'}
			<path class="lightning" d="M16.2 14.5l-5 7h3.6l-1.6 6 6.3-8h-3.8l2.4-5z" />
		{:else if isSnow(condition)}
			{#each columns as x, i (x)}
				<circle class="snow" cx={x} cy={i % 2 ? 26 : 22.6} r="1.5" />
			{/each}
		{:else if wet}
			{#each columns as x (x)}
				<path class="rain" d="M{x + 0.6} 21.6l-1.4 {light ? 3 : 4.8}" />
			{/each}
		{/if}
	{/if}
</svg>

<style>
	svg {
		flex: none;
		width: 30px;
		height: 30px;
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.sun {
		fill: var(--sun);
	}

	.rays {
		stroke: var(--sun);
		stroke-width: 2;
	}

	/* The outline separates the cloud from the sun behind it. */
	.cloud {
		fill: var(--cloud);
		stroke: var(--background);
		stroke-width: 1.6;
		paint-order: stroke;
	}

	.cloud.heavy {
		fill: var(--cloud-heavy);
	}

	.mist {
		stroke: var(--cloud);
		stroke-width: 2.6;
	}

	.rain {
		stroke: var(--rain);
		stroke-width: 2;
	}

	.snow {
		fill: var(--rain);
	}

	.lightning {
		fill: var(--sun);
		stroke: var(--background);
		stroke-width: 1.6;
		paint-order: stroke;
	}
</style>
