import { describe, expect, it, vi } from 'vitest';
import forecastResponse from './fixtures/forecast-munich.json';
import placesResponse from './fixtures/places-muenchen.json';
import { fetchForecast, fetchPlace, searchPlaces, toForecast } from './open-meteo.ts';
import { WeatherError } from './types.ts';

const respondWith = (body: unknown, status = 200) =>
	vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));

describe('toForecast', () => {
	const forecast = toForecast(forecastResponse);

	it('reads local times with the offset of the place', () => {
		expect(new Date(forecast.current.time).toISOString()).toBe('2026-12-27T15:45:00.000Z');
		expect(new Date(forecast.daily[0].sunset).toISOString()).toBe('2026-12-27T15:26:00.000Z');
	});

	it('names the time zone, or the current offset if the browser does not know it', () => {
		const timeZoneOf = (timezone: string, utc_offset_seconds: number) =>
			toForecast({ ...forecastResponse, timezone, utc_offset_seconds }).timeZone;
		expect(forecast.timeZone).toBe('Europe/Berlin');
		expect(timeZoneOf('Future/Zone', 7200)).toBe('Etc/GMT-2');
		expect(timeZoneOf('Future/Zone', -10800)).toBe('Etc/GMT+3');
		expect(timeZoneOf('Future/Zone', 0)).toBe('Etc/GMT+0');
	});

	it('turns columns into rows', () => {
		expect(forecast.hourly).toHaveLength(30);
		expect(forecast.hourly[2]).toMatchObject({
			temperature: 4.4,
			precipitation: 0.6,
			clouds: 0.97
		});
		expect(forecast.daily).toHaveLength(10);
		expect(forecast.daily[8]).toMatchObject({
			date: '2027-01-04',
			condition: 'light-snow',
			temperatureMin: -3.1,
			temperatureMax: -1
		});
	});

	it('reads gusts where the model provides them', () => {
		const gusts = forecastResponse.hourly.time.map((_, i) => (i === 1 ? null : 40 + i));
		const hourly = { ...forecastResponse.hourly, wind_gusts_10m: gusts };
		const rows = toForecast({ ...forecastResponse, hourly }).hourly;
		expect(rows.slice(0, 3).map((row) => row.windGusts)).toEqual([40, null, 42]);
	});

	it('converts 15-minute sums to hourly rates', () => {
		expect(forecast.nextHours[2].precipitation).toBeCloseTo(1.6);
	});

	it('accepts missing values', () => {
		const daily = {
			...forecastResponse.daily,
			precipitation_probability_max: Array<null>(10).fill(null),
			uv_index_max: Array<null>(10).fill(null)
		};
		expect(toForecast({ ...forecastResponse, daily }).daily[0]).toMatchObject({
			precipitationChance: null,
			uvIndex: null
		});
	});
});

describe('fetchForecast', () => {
	it('only sends rounded coordinates', async () => {
		const fetch = respondWith(forecastResponse);
		await fetchForecast({ latitude: 48.13743, longitude: 11.57549 }, { fetch });
		const { searchParams } = fetch.mock.calls[0][0] as URL;
		expect(searchParams.get('latitude')).toBe('48.14');
		expect(searchParams.get('longitude')).toBe('11.58');
	});

	it.each([
		[429, 'rate-limited'],
		[500, 'service']
	])('reports status %i as %s', async (status, reason) => {
		const fetch = respondWith({ error: true }, status);
		await expect(fetchForecast({ latitude: 0, longitude: 0 }, { fetch })).rejects.toMatchObject({
			reason
		});
	});

	it('reports a failed connection', async () => {
		const fetch = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
		const result = fetchForecast({ latitude: 0, longitude: 0 }, { fetch });
		await expect(result).rejects.toBeInstanceOf(WeatherError);
		await expect(result).rejects.toMatchObject({ reason: 'network' });
	});
});

describe('searchPlaces', () => {
	it('returns places with their region', async () => {
		const places = await searchPlaces('München', { fetch: respondWith(placesResponse) });
		expect(places[0]).toEqual({
			id: '2867714',
			name: 'München',
			region: 'Bayern',
			country: 'Deutschland',
			countryCode: 'DE',
			latitude: 48.13743,
			longitude: 11.57549
		});
	});

	it('tries the short name if the full name is unknown', async () => {
		const fetch = vi
			.fn<typeof globalThis.fetch>()
			.mockResolvedValueOnce(Response.json({}))
			.mockResolvedValueOnce(Response.json(placesResponse));
		expect(await searchPlaces('Kochel am See', { fetch })).not.toHaveLength(0);
		const names = fetch.mock.calls.map(([url]) => (url as URL).searchParams.get('name'));
		expect(names).toEqual(['Kochel am See', 'Kochel']);
	});

	it('returns an empty list if nothing was found', async () => {
		expect(await searchPlaces('xyz', { fetch: respondWith({}) })).toEqual([]);
	});
});

describe('fetchPlace', () => {
	it('returns the same place as the search', async () => {
		const [munich] = await searchPlaces('München', { fetch: respondWith(placesResponse) });
		const fetch = respondWith(placesResponse.results[0]);
		expect(await fetchPlace(munich.id, { fetch })).toEqual(munich);
		expect((fetch.mock.calls[0][0] as URL).search).toBe('?id=2867714&language=de');
	});

	it('returns null for an unknown id', async () => {
		const fetch = respondWith({ reason: 'Location ID not found.', error: true }, 400);
		expect(await fetchPlace('1', { fetch })).toBeNull();
	});

	it('does not mistake a failure for an unknown id', async () => {
		await expect(fetchPlace('1', { fetch: respondWith({}, 429) })).rejects.toMatchObject({
			reason: 'rate-limited'
		});
		await expect(fetchPlace('1', { fetch: respondWith({}, 500) })).rejects.toMatchObject({
			reason: 'service'
		});
	});
});
