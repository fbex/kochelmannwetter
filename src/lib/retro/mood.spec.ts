import { describe, expect, it } from 'vitest';
import type { Condition } from '../weather/types.ts';
import { frogMood } from './mood.ts';

const weather = (condition: Condition, temperature: number, windGusts = 10) => ({
	condition,
	temperature,
	windGusts
});

describe('frogMood', () => {
	it('dresses the frog for the weather', () => {
		expect(frogMood(weather('clear', 24), true, 13)).toEqual({
			umbrella: false,
			sunglasses: true,
			scarf: false,
			asleep: false,
			thunder: false,
			storm: false,
			pool: false
		});
		expect(frogMood(weather('snow', -2), true, 13)).toMatchObject({
			umbrella: true,
			sunglasses: false,
			scarf: true
		});
	});

	it('sleeps at night, but not through a polar night', () => {
		const clear = weather('clear', 5);
		expect(frogMood(clear, false, 23)).toMatchObject({ asleep: true, sunglasses: false });
		expect(frogMood(clear, false, 6).asleep).toBe(true);
		expect(frogMood(clear, false, 12).asleep).toBe(false);
		expect(frogMood(clear, true, 23).asleep).toBe(false);
	});

	it('stays awake in thunderstorms and storms', () => {
		expect(frogMood(weather('thunderstorm', 18), false, 23)).toMatchObject({
			thunder: true,
			umbrella: true,
			asleep: false
		});
		expect(frogMood(weather('overcast', 8, 64.9), false, 23)).toMatchObject({
			storm: false,
			asleep: true
		});
		expect(frogMood(weather('overcast', 8, 65), false, 23)).toMatchObject({
			storm: true,
			asleep: false
		});
	});

	it('bathes in the heat, unless there is worse weather or it sleeps', () => {
		expect(frogMood(weather('clear', 30), true, 15)).toMatchObject({
			pool: true,
			sunglasses: true
		});
		expect(frogMood(weather('clear', 29.9), true, 15).pool).toBe(false);
		expect(frogMood(weather('thunderstorm', 31), true, 15).pool).toBe(false);
		expect(frogMood(weather('clear', 31, 70), true, 15).pool).toBe(false);
		expect(frogMood(weather('clear', 30), false, 23)).toMatchObject({ pool: false, asleep: true });
	});
});
