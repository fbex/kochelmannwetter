import { isRain, isSnow } from '../weather/conditions.ts';
import { moonPhase, type SunPosition } from '../weather/sun.ts';
import type { Sample } from '../weather/timeline.ts';

/** Everything the renderer needs to know. All values are plain numbers, so they can be eased. */
export interface Scene {
	/** 0 at the horizon, about 0.8 for a high sun, negative at night. */
	sunHeight: number;
	/** Horizontal position of the sun, from the left in the morning to the right in the evening. */
	sunSide: number;
	/** Phase of the moon: 0 and 1 are new moon, 0.5 is full moon. */
	moon: number;
	/** The following values range from 0 to 1. */
	clouds: number;
	rain: number;
	snow: number;
	haze: number;
	storm: number;
	/** 1 is a light breeze. */
	wind: number;
}

const RAD = Math.PI / 180;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Calm dusk, shown until weather data has arrived. */
export const IDLE_SCENE: Scene = {
	sunHeight: -0.05,
	sunSide: 0.5,
	moon: 0.5,
	clouds: 0.45,
	rain: 0,
	snow: 0,
	haze: 0,
	storm: 0,
	wind: 0.7
};

export function sceneFrom(sample: Sample, sun: SunPosition): Scene {
	const { condition, precipitation } = sample;
	const snow = isSnow(condition) ? intensity(precipitation, 0.8, 0.2) : 0;
	const rain = isRain(condition) ? intensity(precipitation, 1.6, 0.12) : 0;
	const wet = Math.max(rain, snow);
	const storm = condition === 'thunderstorm' ? 1 : 0;
	return {
		sunHeight: clamp(Math.sin(sun.elevation * RAD) * 1.35, -0.6, 0.8),
		sunSide: 0.36 + clamp(sun.hoursFromNoon / 7, -1.1, 1.1) * 0.4, // the text covers the left
		moon: moonPhase(sample.time),
		// Rain from a clear sky would look wrong, even if the model reports few clouds.
		// Thunderclouds always tower, and a few gaps between them let the lightning show their shape.
		clouds: storm ? 0.93 : wet > 0 ? Math.max(sample.clouds, 0.6 + 0.35 * wet) : sample.clouds,
		rain,
		snow,
		// Dense rain would hide the thunderclouds.
		haze: condition === 'fog' ? 0.9 : storm ? rain * 0.4 : Math.max(rain, snow * 0.6),
		storm,
		wind: clamp(sample.windSpeed / 12, 0.2, 4)
	};
}

/** Maps mm/h to 0…1. Light rain is already visible, heavy rain levels off. */
const intensity = (rate: number, scale: number, minimum: number) =>
	Math.max(minimum, 1 - Math.exp(-rate / scale));
