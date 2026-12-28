import { describe, expect, it, vi } from 'vitest';
import { fetchRadar, toRadar, toRadarPixel } from './bright-sky-radar.ts';
import radarResponse from './fixtures/radar-celle.json';
import { WET_RATE } from './radar.ts';

const CELLE = { latitude: 52.6226, longitude: 10.0805, countryCode: 'DE' };
const NOW = Date.parse('2026-12-27T22:13:00Z');
const respondWith = (body: unknown, status = 200) =>
	vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));
const response = radarResponse as unknown as Parameters<typeof toRadar>[0];

describe('fetchRadar', () => {
	it('asks for one hour back and two hours ahead', async () => {
		const fetch = respondWith(radarResponse);
		expect(await fetchRadar(CELLE, { now: NOW, fetch })).toMatchObject({ status: 'ok' });
		const { searchParams } = fetch.mock.calls[0][0] as URL;
		expect(Object.fromEntries(searchParams)).toEqual({
			lat: '52.62',
			lon: '10.08',
			distance: '250000',
			date: '2026-12-27T21:10:00.000Z',
			last_date: '2026-12-28T00:13:00.000Z'
		});
	});

	it('does not ask for places in other countries', async () => {
		const fetch = respondWith(radarResponse);
		expect(await fetchRadar({ ...CELLE, countryCode: 'NO' }, { fetch })).toEqual({
			status: 'not-covered'
		});
		expect(fetch).not.toHaveBeenCalled();
	});

	it('recognises positions outside of the grid', async () => {
		const detail = 'lat/lon lies outside the radar data range';
		expect(await fetchRadar(CELLE, { fetch: respondWith({ detail }, 400) })).toEqual({
			status: 'not-covered'
		});
	});

	it.each([
		['a server error', respondWith({}, 500)],
		['another bad request', respondWith({ detail: 'Invalid date' }, 400)],
		['an unexpected response', respondWith({})],
		['an empty response', respondWith({ ...radarResponse, radar: [] })],
		['a grid of the wrong size', respondWith({ ...radarResponse, bbox: [0, 0, 1, 1] })],
		['no connection', vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))]
	])('never looks dry after %s', async (_, fetch) => {
		expect(await fetchRadar(CELLE, { fetch })).toEqual({ status: 'unavailable' });
	});
});

describe('toRadarPixel', () => {
	it.each([
		['north-west', 55.86208711, 1.46330151, -0.5, -0.5],
		['north-east', 55.84543856, 18.73161645, 1099.5, -0.5],
		['south-east', 45.68460578, 16.58086935, 1099.5, 1199.5],
		['south-west', 45.69642538, 3.566994635, -0.5, 1199.5]
	])('matches the documented %s corner', (_, latitude, longitude, x, y) => {
		const pixel = toRadarPixel(latitude, longitude);
		expect(pixel.x).toBeCloseTo(x, 3);
		expect(pixel.y).toBeCloseTo(y, 3);
	});

	it('matches the position in the response', () => {
		const [top, left] = response.bbox;
		const { x, y } = toRadarPixel(52.62, 10.08);
		expect(x - left).toBeCloseTo(response.latlon_position.x, 2);
		expect(y - top).toBeCloseTo(response.latlon_position.y, 2);
	});
});

describe('toRadar', () => {
	it('tells measurements from the forecast', async () => {
		const { frames } = await toRadar(response);
		expect(frames).toHaveLength(36);
		expect(frames.findLast(({ forecast }) => !forecast)?.time).toBe(
			Date.parse('2026-12-27T22:05:00Z')
		);
	});

	it('shows the same precipitation on the map as at the place', async () => {
		const { frames, bounds, width, height } = await toRadar(response);
		const mercator = (latitude: number) => Math.asinh(Math.tan((latitude * Math.PI) / 180));
		const { west, south, east, north } = bounds;
		const column = Math.floor(((10.08 - west) / (east - west)) * width);
		const row = Math.floor(
			((mercator(north) - mercator(52.62)) / (mercator(north) - mercator(south))) * height
		);
		const last = frames[frames.length - 1];
		expect(last.rate).toBeGreaterThan(WET_RATE);
		expect(Math.abs(last.grid[row * width + column] / 100 - last.rate)).toBeLessThan(0.5);
		expect(frames[0].rate).toBe(0);
	});

	it('keeps the grid inside the area with data', async () => {
		const { bounds, width, height } = await toRadar(response);
		const [top, left, bottom, right] = response.bbox;
		expect(width).toBe(right - left + 1);
		expect(height).toBeGreaterThan(100);
		for (const longitude of [bounds.west, 10, bounds.east]) {
			for (const latitude of [bounds.south, bounds.north]) {
				const { x, y } = toRadarPixel(latitude, longitude);
				expect(x).toBeGreaterThan(left - 0.6);
				expect(x).toBeLessThan(right + 0.6);
				expect(y).toBeGreaterThan(top - 0.6);
				expect(y).toBeLessThan(bottom + 0.6);
			}
		}
	});
});
