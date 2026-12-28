<script lang="ts">
	import { describeCondition } from '#lib/format/describe.ts';
	import { formatDay, formatDegrees, formatPercent } from '#lib/format/format.ts';
	import type { DailyWeather } from '#lib/weather/types.ts';
	import ConditionIcon from './ConditionIcon.svelte';

	let { days, today }: { days: DailyWeather[]; today: string } = $props();

	/** From this day on the forecast only shows a trend. */
	const TREND_FROM = 7;

	const lowest = $derived(Math.min(...days.map((day) => day.temperatureMin)));
	const highest = $derived(Math.max(...days.map((day) => day.temperatureMax)));
	const position = $derived(
		(temperature: number) => ((temperature - lowest) / Math.max(highest - lowest, 1)) * 100
	);

	const color = (temperature: number) =>
		temperature <= -6
			? '#7a7fe0'
			: temperature <= 0
				? '#4f8fe8'
				: temperature <= 5
					? '#2fa9c4'
					: temperature <= 10
						? '#3fb58a'
						: temperature <= 18
							? '#d9a92c'
							: '#ea7434';
</script>

<section>
	<h2>Zehn Tage</h2>
	<ol>
		{#each days as day, i (day.date)}
			<li>
				<b>{formatDay(day.date, today)}</b>
				<ConditionIcon condition={day.condition} />
				<span class="condition" aria-hidden="true">{describeCondition(day.condition)}</span>
				<span class="chance">
					{#if day.precipitationChance !== null && day.precipitationChance >= 0.05}
						<span class="visually-hidden">Niederschlag</span>
						{formatPercent(day.precipitationChance)}
					{/if}
				</span>
				<span class="low">
					<span class="visually-hidden">Tiefstwert</span>
					{formatDegrees(day.temperatureMin)}
				</span>
				<span class={['track', { trend: i >= TREND_FROM }]}>
					<span
						class="range"
						style:left="{position(day.temperatureMin)}%"
						style:right="{100 - position(day.temperatureMax)}%"
						style:background="linear-gradient(90deg, {color(day.temperatureMin)}, {color(
							day.temperatureMax
						)})"
					></span>
				</span>
				<span class="high">
					<span class="visually-hidden">Höchstwert</span>
					{formatDegrees(day.temperatureMax)}
				</span>
			</li>
		{/each}
	</ol>
	<p>Blasse Balken: ab dem achten Tag nur noch ein Trend.</p>
</section>

<style>
	li {
		display: grid;
		grid-template-columns: 98px 26px minmax(0, 1.5fr) 50px 34px minmax(70px, 1fr) 34px;
		align-items: center;
		gap: 12px;
		min-height: 50px;
		border-top: 1px solid var(--line);
		font-variant-numeric: tabular-nums;
	}

	li:first-child {
		border: 0;
	}

	b,
	.high {
		font-weight: 650;
	}

	.chance {
		color: var(--rain);
		font-size: 15px;
		font-weight: 600;
	}

	.low,
	.high {
		text-align: right;
	}

	.low {
		color: var(--text-soft);
	}

	.track {
		position: relative;
		height: 5px;
		border-radius: 3px;
		background: var(--line);
	}

	.range {
		position: absolute;
		inset-block: 0;
		min-width: 5px;
		border-radius: 3px;
	}

	.trend .range {
		opacity: 0.5;
	}

	p {
		margin: 10px 0 0;
		color: var(--text-soft);
		font-size: 14px;
	}

	@media (max-width: 780px) {
		.condition {
			display: none;
		}

		li {
			grid-template-columns: 94px 22px 48px 32px minmax(40px, 1fr) 32px;
			gap: 8px;
		}
	}
</style>
