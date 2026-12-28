import { isWet } from '../weather/conditions.ts';
import type { Sample } from '../weather/timeline.ts';

/** What the frog wears. It follows from the weather, so that a look at the frog is a forecast. */
export interface FrogMood {
	umbrella: boolean;
	sunglasses: boolean;
	scarf: boolean;
	asleep: boolean;
}

/** `hour` is the local hour of the place. */
export function frogMood(
	{ condition, temperature }: Pick<Sample, 'condition' | 'temperature'>,
	isDay: boolean,
	hour: number
): FrogMood {
	return {
		umbrella: isWet(condition),
		sunglasses: isDay && (condition === 'clear' || condition === 'mostly-clear'),
		scarf: temperature < 4,
		// Polar nights are long, but the frog does not sleep through the day.
		asleep: !isDay && (hour >= 22 || hour < 7)
	};
}
