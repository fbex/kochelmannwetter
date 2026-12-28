import { expect, it } from 'vitest';
import { frogMood } from './mood.ts';

it('dresses the frog for the weather', () => {
	expect(frogMood({ condition: 'clear', temperature: 24 }, true, 13)).toEqual({
		umbrella: false,
		sunglasses: true,
		scarf: false,
		asleep: false
	});
	expect(frogMood({ condition: 'snow', temperature: -2 }, true, 13)).toMatchObject({
		umbrella: true,
		sunglasses: false,
		scarf: true
	});
});

it('sleeps at night, but not through a polar night', () => {
	const clear = { condition: 'clear', temperature: 5 } as const;
	expect(frogMood(clear, false, 23)).toMatchObject({ asleep: true, sunglasses: false });
	expect(frogMood(clear, false, 6).asleep).toBe(true);
	expect(frogMood(clear, false, 12).asleep).toBe(false);
	expect(frogMood(clear, true, 23).asleep).toBe(false);
});
