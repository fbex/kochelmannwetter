/**
 * The last forecast of each place, for times without a network. Alerts are left out on
 * purpose: an old alert, or none, could be mistaken for the current situation.
 */
import { coversTimeline } from '../weather/timeline.ts';
import type { Forecast, Place } from '../weather/types.ts';
import { load, save } from './storage.ts';

/**
 * Raise the number when the Forecast type changes, so that old data is not misread. Data from before
 * the time zone fails the check below instead and is replaced by the next forecast.
 */
const KEY = 'forecasts-1';
const MAX_PLACES = 12;

interface SavedForecast {
	placeId: string;
	forecast: Forecast;
}

const isSavedList = (value: unknown): value is SavedForecast[] =>
	Array.isArray(value) &&
	value.every(
		(entry: Partial<SavedForecast> | null) =>
			typeof entry?.placeId === 'string' &&
			typeof entry.forecast?.timeZone === 'string' &&
			Number.isFinite(entry.forecast.current?.time) &&
			Array.isArray(entry.forecast.hourly) &&
			Array.isArray(entry.forecast.daily)
	);

/** The id is enough to find the place again, so no coordinates are stored. */
export function saveForecast({ id }: Place, forecast: Forecast): void {
	save(KEY, [{ placeId: id, forecast }, ...savedExcept(id)].slice(0, MAX_PLACES));
}

/** Null if there is no forecast or it is too old to say anything about the next 24 hours. */
export function loadForecast({ id }: Place, now: number): Forecast | null {
	const entry = load(KEY, isSavedList)?.find(({ placeId }) => placeId === id);
	return entry && coversTimeline(entry.forecast, now) ? entry.forecast : null;
}

export function forgetForecast(id: string): void {
	save(KEY, savedExcept(id));
}

const savedExcept = (id: string): SavedForecast[] =>
	(load(KEY, isSavedList) ?? []).filter(({ placeId }) => placeId !== id);
