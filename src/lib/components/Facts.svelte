<script lang="ts">
	import { describeAge } from '#lib/format/describe.ts';
	import {
		formatDuration,
		formatNumber,
		formatPercent,
		formatTime,
		formatUvIndex,
		formatWindDirection
	} from '#lib/format/format.ts';
	import { daylightKind } from '#lib/weather/sun.ts';
	import type { Forecast, Place } from '#lib/weather/types.ts';

	const HOUR = 3_600_000;

	let {
		forecast,
		place,
		today,
		now
	}: { forecast: Forecast; place: Place; today: string; now: number } = $props();

	const current = $derived(forecast.current);
	const day = $derived(forecast.daily.find(({ date }) => date === today) ?? forecast.daily[0]);
	const daylight = $derived(daylightKind(now, place.latitude));
	/** Wind and humidity are measured, not forecast, so old values name their time. */
	const age = $derived(
		now - current.time > HOUR
			? `, ${describeAge(current.time, now, forecast.utcOffsetSeconds)}`
			: ''
	);
	const time = $derived((instant: number) => formatTime(instant, forecast.utcOffsetSeconds));

	/** Position of the sun on its arc, null while it is below the horizon. */
	const sun = $derived.by(() => {
		const progress = (now - day.sunrise) / (day.sunset - day.sunrise);
		if (daylight !== 'normal' || !(progress > 0 && progress < 1)) return null;
		const angle = Math.PI * (1 - progress);
		return { x: 64 + 54 * Math.cos(angle), y: 64 - 54 * Math.sin(angle) };
	});
</script>

<section>
	<h2>Sonne, Wind und Luft</h2>
	<div class="fact">
		<div>
			<h3>Sonne</h3>
			{#if daylight === 'polar-night'}
				<p>Polarnacht</p>
				<small>Die Sonne bleibt unter dem Horizont</small>
			{:else if daylight === 'polar-day'}
				<p>Mitternachtssonne</p>
				<small>Die Sonne geht nicht unter</small>
			{:else}
				<p>{time(day.sunrise)} bis {time(day.sunset)}</p>
				<small>{formatDuration(day.sunset - day.sunrise)} Tageslicht</small>
			{/if}
		</div>
		<svg viewBox="0 0 128 76" aria-hidden="true">
			<path class="track" d="M10 64A54 54 0 0 1 118 64" />
			<path class="ground" d="M0 64H128" />
			{#if sun}
				<path class="sun-path" d="M10 64A54 54 0 0 1 {sun.x} {sun.y}" />
				<circle class="sun" cx={sun.x} cy={sun.y} r="8" />
			{/if}
		</svg>
	</div>
	<div class="fact">
		<div>
			<h3>Wind{age}</h3>
			<p>
				{formatNumber(current.windSpeed)} km/h aus {formatWindDirection(current.windDirection)}
			</p>
			<small>Böen bis {formatNumber(current.windGusts)} km/h</small>
		</div>
		<svg viewBox="0 0 128 76" aria-hidden="true">
			<circle class="track" cx="90" cy="38" r="34" />
			<path
				class="arrow"
				d="M90 60V18M82 27l8-10 8 10"
				transform="rotate({current.windDirection + 180} 90 38)"
			/>
		</svg>
	</div>
	<div class="fact">
		<div>
			<h3>Luftfeuchte{age}</h3>
			<p>{formatPercent(current.humidity)}</p>
		</div>
		{#if day.uvIndex !== null}
			<div>
				<h3>UV-Index heute</h3>
				<p>{formatUvIndex(day.uvIndex)}</p>
			</div>
		{/if}
	</div>
</section>

<style>
	.fact {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 128px;
		align-items: center;
		gap: 16px;
		padding-block: 18px;
	}

	.fact + .fact {
		border-top: 1px solid var(--line);
	}

	h2 + .fact {
		padding-top: 6px;
	}

	h3 {
		margin: 0;
		color: var(--text-soft);
		font-size: 15px;
		font-weight: 500;
	}

	p {
		margin: 2px 0 0;
		font-size: 20px;
		font-weight: 650;
		line-height: 1.25;
		letter-spacing: -0.01em;
	}

	small {
		display: block;
		color: var(--text-soft);
		font-size: 14px;
	}

	svg {
		width: 128px;
		height: 76px;
		overflow: visible;
		fill: none;
		stroke-width: 3;
	}

	.track {
		stroke: var(--line);
	}

	.ground {
		stroke: var(--text-soft);
		stroke-width: 1;
	}

	.sun-path {
		stroke: var(--sun);
	}

	.sun {
		fill: var(--sun);
	}

	.arrow {
		stroke: var(--text);
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
