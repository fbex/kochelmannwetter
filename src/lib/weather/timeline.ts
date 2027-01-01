import { isSnow, isWet } from './conditions.ts';
import type { Condition, Forecast, HourlyWeather } from './types.ts';

const HOUR = 3_600_000;
const QUARTER = HOUR / 4;

/** Hours the user can travel into the future. */
export const TIMELINE_HOURS = 24;

export interface Sample {
	time: number;
	temperature: number;
	feelsLike: number;
	condition: Condition;
	clouds: number;
	precipitation: number;
	windSpeed: number;
	windGusts: number;
}

/** False if a forecast is too old for the whole timeline. Its end would then be made up. */
export const coversTimeline = ({ hourly }: Forecast, now: number): boolean =>
	(hourly.at(-1)?.time ?? 0) >= now + TIMELINE_HOURS * HOUR;

/** Weather at any moment, interpolated between the hourly values. */
export function sampleAt(forecast: Forecast, time: number): Sample {
	const { hourly, current } = forecast;
	const position = Math.min(Math.max((time - hourly[0].time) / HOUR, 0), hourly.length - 1);
	const index = Math.min(Math.floor(position), hourly.length - 2);
	const [from, to] = [hourly[index], hourly[index + 1]];
	const weight = position - index;
	const between = (key: 'temperature' | 'feelsLike' | 'clouds' | 'windSpeed') =>
		from[key] + (to[key] - from[key]) * weight;

	const sample: Sample = {
		time,
		temperature: between('temperature'),
		feelsLike: between('feelsLike'),
		clouds: between('clouds'),
		windSpeed: between('windSpeed'),
		condition: (weight < 0.5 ? from : to).condition,
		precipitation: precipitationAt(forecast, time),
		windGusts: 0
	};
	// Gusts are never weaker than the wind itself.
	sample.windGusts = covering(hourly, time, HOUR)?.windGusts ?? sample.windSpeed;

	// The current values are more precise than the interpolated hourly ones.
	if (Math.abs(time - current.time) < QUARTER) {
		sample.temperature = current.temperature;
		sample.feelsLike = current.feelsLike;
		sample.clouds = current.clouds;
		sample.windSpeed = current.windSpeed;
		sample.windGusts = current.windGusts;
		sample.condition = current.condition;
	}
	// The 15-minute steps can show a shower that the hourly condition misses.
	if (sample.precipitation >= 0.4 && !isWet(sample.condition)) {
		sample.condition = sample.temperature < 0.5 ? 'light-snow' : 'light-rain';
	}
	return sample;
}

/** Precipitation and gusts cover the step that ends at their time. */
const covering = <T extends { time: number }>(steps: T[], time: number, length: number) =>
	steps.find((step) => time <= step.time && time > step.time - length);

const precipitationAt = ({ nextHours, hourly }: Forecast, time: number): number =>
	(covering(nextHours, time, QUARTER) ?? covering(hourly, time, HOUR))?.precipitation ?? 0;

/**
 * Shape of a temperature curve: 0 for the warmest moment, 1 for the coldest. `temperatures` has
 * four values per hour. A range of less than 4 degrees stays flat.
 */
export function curveShape(temperatures: number[]): number[] {
	const highest = Math.max(...temperatures);
	const range = Math.max(highest - Math.min(...temperatures), 4);
	return temperatures.map((_, i) => {
		// Average over two hours, a horizon has no corners.
		const near = temperatures.slice(Math.max(0, i - 4), i + 5);
		const mean = near.reduce((sum, value) => sum + value, 0) / near.length;
		return (highest - mean) / range;
	});
}

export interface NextChange {
	kind: 'dry' | 'rain' | 'snow';
	time: number;
}

/** The next moment at which precipitation starts or stops, if it is near enough to matter. */
export function nextChange(forecast: Forecast, from: number, maxHours = 9): NextChange | null {
	const wetNow = isWet(sampleAt(forecast, from).condition);
	const last = Math.min(from + maxHours * HOUR, (forecast.hourly.at(-1) as HourlyWeather).time);
	for (let time = from + QUARTER; time <= last; time += QUARTER) {
		const { condition } = sampleAt(forecast, time);
		if (isWet(condition) !== wetNow) {
			return { kind: wetNow ? 'dry' : isSnow(condition) ? 'snow' : 'rain', time };
		}
	}
	return null;
}
