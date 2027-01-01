import { describe, expect, it } from 'vitest';
import type { Sample } from '../weather/timeline.ts';
import { sceneFrom } from './scene.ts';

const sample: Sample = {
	time: 0,
	temperature: 5,
	feelsLike: 3,
	condition: 'clear',
	clouds: 0.1,
	precipitation: 0,
	windSpeed: 12,
	windGusts: 20
};
const noon = { elevation: 40, hoursFromNoon: 0 };

describe('sceneFrom', () => {
	it('keeps a clear sky dry', () => {
		expect(sceneFrom(sample, noon)).toMatchObject({ rain: 0, snow: 0, haze: 0, storm: 0, wind: 1 });
	});

	it('never rains from a clear sky', () => {
		const scene = sceneFrom({ ...sample, condition: 'rain', precipitation: 2 }, noon);
		expect(scene.rain).toBeGreaterThan(0.5);
		expect(scene.clouds).toBeGreaterThan(0.8);
	});

	it('shows snow instead of rain', () => {
		const scene = sceneFrom({ ...sample, condition: 'snow', precipitation: 1 }, noon);
		expect(scene.snow).toBeGreaterThan(0.5);
		expect(scene.rain).toBe(0);
	});

	it('keeps thunderclouds visible behind the rain, whatever the reported cloud cover', () => {
		const storms = [0.3, 1].map((clouds) =>
			sceneFrom({ ...sample, condition: 'thunderstorm', precipitation: 9, clouds }, noon)
		);
		expect(storms[0]).toMatchObject({ storm: 1, clouds: storms[1].clouds });
		expect(storms[0].rain).toBeGreaterThan(0.9);
		expect(storms[0].haze).toBeLessThan(0.5);
	});

	it('moves the sun from left to right and below the horizon at night', () => {
		const [morning, evening] = [-6, 6].map(
			(hoursFromNoon) => sceneFrom(sample, { elevation: 5, hoursFromNoon }).sunSide
		);
		expect(morning).toBeLessThan(0.1);
		expect(evening).toBeGreaterThan(0.6);
		expect(sceneFrom(sample, { elevation: -30, hoursFromNoon: 10 }).sunHeight).toBeLessThan(-0.3);
	});
});
