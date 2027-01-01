import { isWet } from '../weather/conditions.ts';
import type { Sample } from '../weather/timeline.ts';

/** What the frog wears and does. It follows from the weather, so that a look at it is a forecast. */
export interface FrogMood {
	umbrella: boolean;
	sunglasses: boolean;
	scarf: boolean;
	asleep: boolean;
	/** Afraid of the lightning. */
	thunder: boolean;
	/** The wind turns the umbrella inside out and pulls at the scarf. */
	storm: boolean;
	/** Sits in a paddling pool with an ice cream. */
	pool: boolean;
}

/** From these gusts on, in km/h, the German weather service warns of "Sturmböen". */
const STORM_GUSTS = 65;
/** A hot day ("heißer Tag") reaches this temperature. */
const HEAT = 30;

/** `hour` is the local hour of the place. */
export function frogMood(
	{ condition, temperature, windGusts }: Pick<Sample, 'condition' | 'temperature' | 'windGusts'>,
	isDay: boolean,
	hour: number
): FrogMood {
	const umbrella = isWet(condition);
	const thunder = condition === 'thunderstorm';
	const storm = windGusts >= STORM_GUSTS;
	// Polar nights are long, but the frog does not sleep through the day. Nor through a storm.
	const asleep = !isDay && (hour >= 22 || hour < 7) && !thunder && !storm;
	return {
		umbrella,
		sunglasses: isDay && (condition === 'clear' || condition === 'mostly-clear'),
		scarf: temperature < 4,
		asleep,
		thunder,
		storm,
		// Rain and storm matter more than the heat.
		pool: temperature >= HEAT && !umbrella && !storm && !asleep
	};
}
