import { describe, expect, it } from 'vitest';
import forecastResponse from './fixtures/forecast-munich.json';
import { toForecast } from './open-meteo.ts';
import { coversTimeline, curveShape, nextChange, sampleAt } from './timeline.ts';

const forecast = toForecast(forecastResponse);
const at = (time: string) => Date.parse(`${time}+01:00`);

describe('coversTimeline', () => {
	it('needs values for the next 24 hours', () => {
		expect(coversTimeline(forecast, at('2026-12-27T21:00'))).toBe(true);
		expect(coversTimeline(forecast, at('2026-12-27T21:01'))).toBe(false);
	});
});

describe('sampleAt', () => {
	it('interpolates between hours', () => {
		expect(sampleAt(forecast, at('2026-12-27T20:30')).temperature).toBeCloseTo(3.5);
	});

	it('uses the current values for now', () => {
		expect(sampleAt(forecast, forecast.current.time).temperature).toBe(4.5);
	});

	it('prefers 15-minute precipitation and falls back to hours', () => {
		expect(sampleAt(forecast, at('2026-12-27T17:10')).precipitation).toBeCloseTo(1.6);
		expect(sampleAt(forecast, at('2026-12-28T05:30')).precipitation).toBeCloseTo(0.3);
	});

	it('takes the gusts of the running hour, or the wind if they are unknown', () => {
		const gusty = forecast.hourly.map((hour, i) => ({ ...hour, windGusts: i * 10 }));
		const sample = (time: string) => sampleAt({ ...forecast, hourly: gusty }, at(time));
		expect(sample('2026-12-27T18:10').windGusts).toBe(30);
		expect(sample('2026-12-27T19:00').windGusts).toBe(30);
		expect(sampleAt(forecast, forecast.current.time).windGusts).toBe(16.6);
		expect(sampleAt(forecast, at('2026-12-27T20:00')).windGusts).toBe(9.2);
	});

	it('stays within the forecast', () => {
		expect(sampleAt(forecast, at('2027-02-01T00:00')).temperature).toBe(6.9);
	});

	it('shows a shower that the hourly condition misses', () => {
		const dry = forecast.hourly.map((hour) => ({ ...hour, condition: 'overcast' as const }));
		const sample = sampleAt({ ...forecast, hourly: dry }, at('2026-12-27T17:10'));
		expect(sample.condition).toBe('light-rain');
	});
});

describe('nextChange', () => {
	it('finds the end of the rain', () => {
		expect(nextChange(forecast, at('2026-12-27T17:00'))).toEqual({
			kind: 'dry',
			time: at('2026-12-27T19:30')
		});
	});

	it('finds the start of the rain', () => {
		expect(nextChange(forecast, at('2026-12-27T21:00'))).toEqual({
			kind: 'rain',
			time: at('2026-12-28T03:30')
		});
	});

	it('ignores changes that are far away', () => {
		expect(nextChange(forecast, at('2026-12-27T21:00'), 3)).toBeNull();
	});
});

describe('curveShape', () => {
	it('reaches from the warmest to the coldest moment', () => {
		const shape = curveShape([...Array<number>(12).fill(20), ...Array<number>(12).fill(10)]);
		expect(shape[0]).toBe(0);
		expect(shape[23]).toBe(1);
		expect(shape[12]).toBeGreaterThan(0.4);
		expect(shape[12]).toBeLessThan(0.7);
	});

	it('stays flat when the temperature hardly changes', () => {
		expect(
			Math.max(...curveShape([...Array<number>(12).fill(10), ...Array<number>(12).fill(9)]))
		).toBe(0.25);
	});
});
