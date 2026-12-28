<script lang="ts">
	import { describeAge, describeAirQuality, describePollen } from '#lib/format/describe.ts';
	import {
		formatDuration,
		formatNumber,
		formatTime,
		formatUvIndex,
		formatWindDirection
	} from '#lib/format/format.ts';
	import { daylightKind } from '#lib/weather/sun.ts';
	import type { AirQualityResult, Forecast, Place } from '#lib/weather/types.ts';
	import PixelArt from './PixelArt.svelte';
	import { counter } from './sprites.ts';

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
	const daylight = $derived(daylightKind(now, place.latitude));
	const pollen = $derived(airQuality?.status === 'ok' ? airQuality.pollen : []);
	const time = $derived((instant: number) => formatTime(instant, forecast.timeZone));
	/** Wind and humidity are measured, not forecast, so old values name their time. */
	const age = $derived(
		now - current.time > HOUR ? describeAge(current.time, now, forecast.timeZone) : ''
	);
</script>

<!-- Like a visitor counter, with zeros in front. Screen readers get the number without them. -->
{#snippet count(value: number, unit = '')}
	<PixelArt
		sprite={counter(String(Math.round(value)).padStart(3, '0') + unit)}
		label="{formatNumber(value)}{unit && ' '}{unit}"
	/>
{/snippet}

<section>
	<h2>Wetterfacts mit Kochelmann</h2>
	<table>
		<tbody>
			{#if daylight === 'normal'}
				<tr>
					<th scope="row">Sonne auf</th>
					<td>
						<PixelArt sprite={counter(time(day.sunrise))} label="{time(day.sunrise)} Uhr" />
					</td>
				</tr>
				<tr>
					<th scope="row">Sonne unter</th>
					<td><PixelArt sprite={counter(time(day.sunset))} label="{time(day.sunset)} Uhr" /></td>
				</tr>
				<tr>
					<th scope="row">Tageslicht</th>
					<td>{formatDuration(day.sunset - day.sunrise)}</td>
				</tr>
			{:else}
				<tr>
					<th scope="row">Sonne</th>
					<td>{daylight === 'polar-night' ? 'Polarnacht' : 'Mitternachtssonne'}</td>
				</tr>
			{/if}
			<tr>
				<th scope="row">Wind aus {formatWindDirection(current.windDirection)}</th>
				<td>{@render count(current.windSpeed)} km/h</td>
			</tr>
			<tr><th scope="row">Böen</th><td>{@render count(current.windGusts)} km/h</td></tr>
			<tr>
				<th scope="row">Luftfeuchte</th>
				<td>{@render count(current.humidity * 100, '%')}</td>
			</tr>
			{#if day.uvIndex !== null}
				<tr><th scope="row">UV-Index heute</th><td>{formatUvIndex(day.uvIndex)}</td></tr>
			{/if}
			<tr>
				<th scope="row">Luftqualität{airQuality?.status === 'unavailable' ? ', Pollen' : ''}</th>
				<td>
					{#if airQuality?.status === 'ok'}
						{describeAirQuality(airQuality.index)}
					{:else}
						{airQuality ? 'Gerade nicht abrufbar' : 'Wird abgerufen …'}
					{/if}
				</td>
			</tr>
			{#if pollen.length > 0}
				<tr><th scope="row">Pollen heute</th><td>{pollen.map(describePollen).join('; ')}</td></tr>
			{/if}
		</tbody>
	</table>
	{#if age}<p>Wind und Luftfeuchte: {age}</p>{/if}
	<blockquote>
		<p>Ich bin schon wieder völlig untersommert.</p>
		<footer>Homer in <cite>Ilias</cite></footer>
	</blockquote>
</section>

<style>
	td {
		padding-right: 14px;
		text-align: right;
	}

	td > :global(canvas) {
		vertical-align: middle;
	}

	p {
		margin: 10px 0 0;
	}

	blockquote {
		margin: 26px 0 0;
		padding-left: 14px;
		border-left: 5px solid #eee;
		font-size: 20px;
	}

	blockquote p {
		margin: 0;
	}

	footer {
		color: #fff;
		font-size: 16px;
	}
</style>
