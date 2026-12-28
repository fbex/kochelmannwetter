import { describeOutlook } from '../format/describe.ts';
import { formatDay, formatTime, localDate } from '../format/format.ts';
import { sceneFrom, type Scene } from '../sky/scene.ts';
import { sunPosition } from '../weather/sun.ts';
import { nextChange, sampleAt, type Sample } from '../weather/timeline.ts';
import type { Forecast, Place } from '../weather/types.ts';

const HOUR = 3_600_000;
const QUARTER = HOUR / 4;

/** Everything the app says and draws about the chosen moment. */
export interface Moment {
	time: number;
	isDay: boolean;
	/** For example "Morgen, 08:15 Uhr". */
	label: string;
	/** For example "08:15". */
	shortLabel: string;
	sample: Sample;
	outlook: string;
	scene: Scene;
}

/** The weather `hours` after `now`. */
export function momentAt(forecast: Forecast, place: Place, now: number, hours: number): Moment {
	const { timeZone } = forecast;
	// Later moments snap to quarter hours, so that they read as round times.
	const time = hours === 0 ? now : Math.round((now + hours * HOUR) / QUARTER) * QUARTER;
	const sample = sampleAt(forecast, time);
	const sun = sunPosition(time, place.latitude, place.longitude);
	const day = formatDay(localDate(time, timeZone), localDate(now, timeZone));
	const clock = formatTime(time, timeZone);
	const isDay = sun.elevation > -0.833;
	return {
		time,
		isDay,
		label: hours === 0 ? 'Jetzt' : `${day}, ${clock} Uhr`,
		shortLabel: hours === 0 ? 'Jetzt' : clock,
		sample,
		outlook: describeOutlook(sample.condition, isDay, nextChange(forecast, time), timeZone),
		scene: sceneFrom(sample, sun)
	};
}
