<script lang="ts">
	import { describeAge, describeAirQuality, describePollen } from '#lib/format/describe.ts';
	import {
		formatDuration,
		formatNumber,
		formatPercent,
		formatTime,
		formatUvIndex,
		formatWindDirection
	} from '#lib/format/format.ts';
	import { daylightKind } from '#lib/weather/sun.ts';
	import type { AirQualityResult, Forecast, Place } from '#lib/weather/types.ts';

	const HOUR = 3_600_000;

	let {
		forecast,
		place,
		today,
		now,
		airQuality
	}: {
		forecast: Forecast;
		place: Place;
		today: string;
		now: number;
		airQuality: AirQualityResult | null;
	} = $props();

	const current = $derived(forecast.current);
	const day = $derived(forecast.daily.find(({ date }) => date === today) ?? forecast.daily[0]);
	const pollen = $derived(airQuality?.status === 'ok' ? airQuality.pollen : []);
	const daylight = $derived(daylightKind(now, place.latitude));
	/** Wind and humidity are measured, not forecast, so old values name their time. */
	const age = $derived(
		now - current.time > HOUR ? describeAge(current.time, now, forecast.utcOffsetSeconds) : ''
	);
	const time = $derived((instant: number) => formatTime(instant, forecast.utcOffsetSeconds));

	/** Position of the sun on its arc, null while it is below the horizon. */
	const sun = $derived.by(() => {
		const progress = (now - day.sunrise) / (day.sunset - day.sunrise);
		if (daylight !== 'normal' || !(progress > 0 && progress < 1)) return null;
		const angle = Math.PI * (1 - progress);
		return { x: 70 + 58 * Math.cos(angle), y: 70 - 58 * Math.sin(angle) };
	});

	/** One stroke for every ten degrees, longer ones for the main directions. */
	const COMPASS = Array.from({ length: 36 }, (_, i) => i * 10);
	/** The scale of the World Health Organization ends at 11 and more. */
	const UV_MAX = 11;
	/** The European index calls everything above extremely poor. */
	const AIR_MAX = 100;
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
		<svg viewBox="0 0 140 84" aria-hidden="true">
			<path class="track dotted" d="M12 70A58 58 0 0 1 128 70" />
			<path class="ground" d="M0 70H140" />
			{#if sun}
				<path class="sun-path" d="M12 70A58 58 0 0 1 {sun.x} {sun.y}" />
				<circle class="halo" cx={sun.x} cy={sun.y} r="14" />
				<circle class="sun" cx={sun.x} cy={sun.y} r="7" />
			{/if}
		</svg>
	</div>
	<div class="fact">
		<div>
			<h3>Wind{age && `, ${age}`}</h3>
			<p>
				{formatNumber(current.windSpeed)} km/h aus {formatWindDirection(current.windDirection)}
			</p>
			<small>Böen bis {formatNumber(current.windGusts)} km/h</small>
		</div>
		<svg class="compass" viewBox="0 0 104 104" aria-hidden="true">
			{#each COMPASS as angle (angle)}
				<path
					class={['tick', { main: angle % 90 === 0 }]}
					d="M52 2v{angle % 90 === 0 ? 9 : 5}"
					transform="rotate({angle} 52 52)"
				/>
			{/each}
			<text x="52" y="24">N</text>
			<g transform="rotate({current.windDirection + 180} 52 52)">
				<path class="shaft" d="M52 84V34" />
				<path class="arrow" d="M52 17l8.5 19-8.5-4.5-8.5 4.5z" />
			</g>
		</svg>
	</div>
	<div class="fact scales">
		<div>
			<h3>Luftfeuchte</h3>
			<p>{formatPercent(current.humidity)}</p>
			<div class="scale humidity" style:--value={current.humidity} aria-hidden="true"></div>
			{#if age}<small>{age}</small>{/if}
		</div>
		{#if day.uvIndex !== null}
			<div>
				<h3>UV-Index heute</h3>
				<p>{formatUvIndex(day.uvIndex)}</p>
				<div
					class="scale uv"
					style:--value={Math.min(day.uvIndex / UV_MAX, 1)}
					aria-hidden="true"
				></div>
			</div>
		{/if}
		<div>
			<h3>Luftqualität{airQuality?.status === 'unavailable' ? ', Pollen' : ''}</h3>
			{#if airQuality?.status === 'ok'}
				<p>{describeAirQuality(airQuality.index)}</p>
				<div
					class="scale air"
					style:--value={Math.min(airQuality.index / AIR_MAX, 1)}
					aria-hidden="true"
				></div>
			{:else}
				<small>{airQuality ? 'Gerade nicht abrufbar' : 'Wird abgerufen …'}</small>
			{/if}
		</div>
		<!-- Only appears when it matters. An empty list must not read as "no pollen", see docs/apis/open-meteo.md. -->
		{#if pollen.length > 0}
			<div>
				<h3>Pollen heute</h3>
				<p>{describePollen(pollen[0])}</p>
				{#each pollen.slice(1) as other (other.kind)}
					<small>{describePollen(other)}</small>
				{/each}
			</div>
		{/if}
	</div>
</section>

<style>
	.fact {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 140px;
		align-items: center;
		gap: 16px;
		padding-block: 22px;
	}

	.fact + .fact {
		border-top: 1px solid var(--line);
	}

	h2 + .fact {
		padding-top: 6px;
	}

	.scales {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
		gap: 26px 32px;
	}

	h3 {
		margin: 0;
		color: var(--text-soft);
		font-size: 15px;
		font-weight: 450;
	}

	p {
		margin: 2px 0 0;
		font-size: 21px;
		font-weight: 550;
		line-height: 1.25;
		letter-spacing: -0.02em;
	}

	small {
		display: block;
		margin-top: 2px;
		color: var(--text-soft);
		font-size: 14px;
	}

	svg {
		justify-self: end;
		width: 140px;
		height: 84px;
		overflow: visible;
		fill: none;
		stroke-width: 3;
		stroke-linecap: round;
	}

	.compass {
		width: 104px;
		height: 104px;
	}

	.track {
		stroke: var(--text-soft);
		stroke-width: 2;
	}

	.dotted {
		stroke-dasharray: 0 6.07;
	}

	.ground {
		stroke: var(--line);
		stroke-width: 1.5;
	}

	.sun-path {
		stroke: var(--sun);
	}

	.sun,
	.halo {
		fill: var(--sun);
	}

	.halo {
		opacity: 0.25;
	}

	.tick {
		stroke: var(--text-soft);
		stroke-width: 1.25;
		opacity: 0.55;
	}

	.tick.main {
		stroke: var(--text);
		stroke-width: 2;
		opacity: 1;
	}

	text {
		fill: var(--text-soft);
		font-size: 11px;
		font-weight: 600;
		text-anchor: middle;
	}

	.shaft {
		stroke: var(--text);
		stroke-width: 2.5;
	}

	.arrow {
		fill: var(--rain);
		stroke: var(--background);
		stroke-width: 3;
		stroke-linejoin: round;
		paint-order: stroke;
	}

	/* The marker stays inside the scale at both ends. */
	.scale {
		position: relative;
		height: 6px;
		margin-top: 14px;
		border-radius: 3px;
	}

	.scale + small {
		margin-top: 9px;
	}

	.scale::after {
		content: '';
		position: absolute;
		top: 50%;
		left: calc(6px + var(--value) * (100% - 12px));
		width: 12px;
		height: 12px;
		border: 3px solid var(--text);
		border-radius: 50%;
		background: var(--background);
		box-shadow: 0 0 0 2px var(--background);
		translate: -50% -50%;
	}

	.air {
		background: linear-gradient(
			90deg in oklch,
			oklch(0.76 0.17 148),
			oklch(0.84 0.17 95) 40%,
			oklch(0.72 0.19 50) 65%,
			oklch(0.6 0.22 20) 85%,
			oklch(0.5 0.19 0)
		);
	}

	.humidity {
		background: linear-gradient(90deg, var(--line), var(--rain));
	}

	.uv {
		background: linear-gradient(
			90deg in oklch,
			oklch(0.76 0.17 148),
			oklch(0.84 0.17 95) 35%,
			oklch(0.72 0.19 50) 62%,
			oklch(0.6 0.22 20) 80%,
			oklch(0.55 0.21 310)
		);
	}
</style>
