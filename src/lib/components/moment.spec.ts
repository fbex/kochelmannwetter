import { describe, expect, it } from 'vitest';
import forecastResponse from '../weather/fixtures/forecast-munich.json';
import { toForecast } from '../weather/open-meteo.ts';
import { momentAt } from './moment.ts';

const forecast = toForecast(forecastResponse);
const munich = { id: '2867714', name: 'München', latitude: 48.14, longitude: 11.58 };
const now = Date.parse('2026-12-27T15:50:00Z');

describe('momentAt', () => {
	it('shows the current values for now', () => {
		const moment = momentAt(forecast, munich, now, 0);
		expect(moment).toMatchObject({ time: now, label: 'Jetzt', shortLabel: 'Jetzt' });
		expect(moment.sample.time).toBe(now);
	});

	it('snaps later moments to quarter hours and names the day', () => {
		expect(momentAt(forecast, munich, now, 1)).toMatchObject({
			time: Date.parse('2026-12-27T15:45:00Z') + 3_600_000,
			label: 'Heute, 17:45 Uhr',
			shortLabel: '17:45'
		});
		expect(momentAt(forecast, munich, now, 16).label).toBe('Morgen, 08:45 Uhr');
	});

	it('takes text and sky from the same moment', () => {
		const dusk = momentAt(forecast, munich, now, 0);
		const night = momentAt(forecast, munich, now, 8);
		const noon = momentAt(forecast, munich, now, 20);
		expect([dusk, night, noon].map(({ isDay }) => isDay)).toEqual([false, false, true]);
		expect(noon.scene.sunHeight).toBeGreaterThan(0);
		expect(night.scene.sunHeight).toBeLessThan(0);
	});

	it('uses the time zone of the place', () => {
		const tokyo = { ...forecast, timeZone: 'Asia/Tokyo' };
		expect(momentAt(tokyo, munich, now, 1).label).toBe('Heute, 01:45 Uhr');
	});
});
