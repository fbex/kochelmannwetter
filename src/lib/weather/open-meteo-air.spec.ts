import { describe, expect, it, vi } from 'vitest';
import airQualityResponse from './fixtures/air-quality-munich.json';
import { fetchAirQuality, toAirQuality } from './open-meteo-air.ts';

const MUNICH = { latitude: 48.13743, longitude: 11.57549 };
const respondWith = (body: unknown, status = 200) =>
	vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));

const { current, hourly } = airQualityResponse;
const day = <T>(value: T) => Array<T>(24).fill(value);

describe('fetchAirQuality', () => {
	it('returns the index in winter without mentioning pollen', async () => {
		const result = await fetchAirQuality(MUNICH, { fetch: respondWith(airQualityResponse) });
		expect(result).toEqual({ status: 'ok', index: current.european_aqi, pollen: [] });
	});

	it('only sends rounded coordinates', async () => {
		const fetch = respondWith(airQualityResponse);
		await fetchAirQuality(MUNICH, { fetch });
		const { searchParams } = fetch.mock.calls[0][0] as URL;
		expect(searchParams.get('latitude')).toBe('48.14');
		expect(searchParams.get('longitude')).toBe('11.58');
	});

	it.each([
		['a server error', respondWith({}, 500)],
		['an unexpected response', respondWith({})],
		['a missing index', respondWith({ current: { european_aqi: null }, hourly })],
		['no connection', vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))]
	])('is unavailable after %s', async (_, fetch) => {
		expect(await fetchAirQuality(MUNICH, { fetch })).toEqual({ status: 'unavailable' });
	});

	it('passes on that the caller aborted', async () => {
		const fetch = vi.fn(() => Promise.reject(new DOMException('Aborted', 'AbortError')));
		await expect(fetchAirQuality(MUNICH, { fetch, signal: AbortSignal.abort() })).rejects.toThrow(
			'Aborted'
		);
	});
});

describe('toAirQuality', () => {
	const pollenOf = (values: Partial<Record<keyof typeof hourly, (number | null)[]>>) =>
		toAirQuality({ current, hourly: { ...hourly, ...values } });

	it('lists relevant pollen, the strongest first', () => {
		expect(
			pollenOf({ alder_pollen: day(9), grass_pollen: day(3), birch_pollen: day(100) })
		).toMatchObject({
			pollen: [
				{ kind: 'birch', level: 'high' },
				{ kind: 'grass', level: 'moderate' }
			]
		});
	});

	it('rates the mean of the day, not a single hour', () => {
		expect(pollenOf({ birch_pollen: [200, ...Array<number>(23).fill(0)] })).toMatchObject({
			pollen: []
		});
	});

	it('accepts places without pollen data', () => {
		const none = day(null);
		expect(pollenOf({ birch_pollen: none, grass_pollen: none })).toMatchObject({ pollen: [] });
	});
});
