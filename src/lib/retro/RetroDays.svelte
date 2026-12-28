<script lang="ts">
	import { describeCondition } from '#lib/format/describe.ts';
	import { formatDay, formatDegrees, formatPercent } from '#lib/format/format.ts';
	import { temperatureColor } from '#lib/format/temperature-color.ts';
	import type { DailyWeather } from '#lib/weather/types.ts';
	import PixelArt from './PixelArt.svelte';
	import { conditionIcon } from './sprites.ts';

	let { days, today }: { days: DailyWeather[]; today: string } = $props();

	/** From this day on the forecast only shows a trend. */
	const TREND_FROM = 7;

	const lowest = $derived(Math.min(...days.map((day) => day.temperatureMin)));
	const highest = $derived(Math.max(...days.map((day) => day.temperatureMax)));
	const position = $derived(
		(temperature: number) => ((temperature - lowest) / Math.max(highest - lowest, 1)) * 100
	);
</script>

<section>
	<h2>Zehn Tage <span class="new" aria-hidden="true">NEU!</span></h2>
	<table>
		<thead class="visually-hidden">
			<tr>
				<th>Tag</th>
				<th>Wetter</th>
				<th>Niederschlag</th>
				<th>Tiefstwert</th>
				<th>Höchstwert</th>
			</tr>
		</thead>
		<tbody>
			{#each days as day, i (day.date)}
				<tr>
					<th scope="row">{formatDay(day.date, today)}</th>
					<td class="icon">
						<PixelArt
							sprite={conditionIcon(day.condition)}
							label={describeCondition(day.condition)}
						/>
					</td>
					<td class="condition" aria-hidden="true">{describeCondition(day.condition)}</td>
					<td class="chance">
						{#if day.precipitationChance !== null && day.precipitationChance >= 0.05}
							{formatPercent(day.precipitationChance)}
						{/if}
					</td>
					<td class="number">{formatDegrees(day.temperatureMin)}</td>
					<td class="bar" aria-hidden="true">
						<div>
							<span
								class={{ trend: i >= TREND_FROM }}
								style:left="{position(day.temperatureMin)}%"
								style:right="{100 - position(day.temperatureMax)}%"
								style:--from={temperatureColor(day.temperatureMin)}
								style:--to={temperatureColor(day.temperatureMax)}
							></span>
						</div>
					</td>
					<td class="number"><b>{formatDegrees(day.temperatureMax)}</b></td>
				</tr>
			{/each}
		</tbody>
	</table>
	<p>Blasse Balken: ab dem achten Tag nur noch ein Trend.</p>
</section>

<style>
	.new {
		display: inline-block;
		margin-left: 6px;
		padding: 0 7px;
		background: #c00;
		color: #ff0;
		font-size: 17px;
		text-shadow: none;
		rotate: -7deg;
	}

	.icon {
		width: 64px;
	}

	.icon > :global(canvas) {
		display: block;
	}

	.chance {
		width: 64px;
		color: var(--sheet-rain);
		font-weight: 700;
		white-space: nowrap;
	}

	.number {
		width: 48px;
		text-align: right;
	}

	.bar {
		width: 30%;
	}

	.bar div {
		position: relative;
		height: 22px;
		border: 2px inset #ddd;
		background: light-dark(#fff, #333);
	}

	/* The progress bar of the first page. */
	.bar span {
		position: absolute;
		inset-block: 0;
		min-width: 8px;
		background:
			repeating-linear-gradient(115deg, #fff5 0 7px, #0000 7px 14px),
			linear-gradient(90deg, var(--from), var(--to));
	}

	.trend {
		opacity: 0.5;
	}

	p {
		margin: 10px 0 0;
		font-size: 15px;
	}

	@media (max-width: 780px) {
		.condition {
			display: none;
		}

		.icon {
			width: 56px;
		}

		.chance {
			width: 50px;
			font-size: 15px;
		}

		.number {
			width: 38px;
		}
	}
</style>
