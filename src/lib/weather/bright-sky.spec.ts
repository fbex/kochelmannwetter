import { describe, expect, it, vi } from 'vitest';
import { fetchAlerts, toAlerts } from './bright-sky.ts';
import alertsResponse from './fixtures/alerts-munich.json';

const MUNICH = { latitude: 48.14, longitude: 11.58, countryCode: 'DE' };
const respondWith = (body: unknown, status = 200) =>
	vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));

describe('fetchAlerts', () => {
	it('returns alerts in the app model', async () => {
		const result = await fetchAlerts(MUNICH, { fetch: respondWith(alertsResponse) });
		expect(result).toMatchObject({
			status: 'ok',
			alerts: [
				{ severity: 'moderate', event: 'STURMBÖEN', onset: Date.parse('2026-12-28T02:00:00Z') }
			]
		});
	});

	it('does not ask for places in other countries', async () => {
		const fetch = respondWith(alertsResponse);
		expect(await fetchAlerts({ ...MUNICH, countryCode: 'NO' }, { fetch })).toEqual({
			status: 'not-covered'
		});
		expect(fetch).not.toHaveBeenCalled();
	});

	it('treats 404 as a place outside Germany', async () => {
		expect(await fetchAlerts(MUNICH, { fetch: respondWith({}, 404) })).toEqual({
			status: 'not-covered'
		});
	});

	it.each([
		['a server error', respondWith({}, 500)],
		['an unexpected response', respondWith({})],
		['no connection', vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))]
	])('never reports "no alerts" after %s', async (_, fetch) => {
		expect(await fetchAlerts(MUNICH, { fetch })).toEqual({ status: 'unavailable' });
	});
});

describe('toAlerts', () => {
	const [alert] = alertsResponse.alerts;

	it('drops test alerts and puts the most severe alert first', () => {
		const alerts = toAlerts({
			alerts: [
				alert,
				{ ...alert, id: 2, status: 'test', severity: 'extreme' },
				{ ...alert, id: 3, severity: 'severe' }
			]
		});
		expect(alerts.map(({ id }) => id)).toEqual(['3', String(alert.id)]);
	});
});
