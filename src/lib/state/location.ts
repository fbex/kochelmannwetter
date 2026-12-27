import { roundCoordinate } from '../weather/http.ts';
import type { Place } from '../weather/types.ts';
import { HERE_ID } from './places.svelte.ts';

export type LocationFailure = 'denied' | 'unavailable';

/** Asks the browser for the location. The exact position never leaves this function. */
export function locate(): Promise<Place | LocationFailure> {
	return new Promise((resolve) => {
		if (!('geolocation' in navigator)) {
			resolve('unavailable');
			return;
		}
		navigator.geolocation.getCurrentPosition(
			({ coords }) =>
				resolve({
					id: HERE_ID,
					name: 'Mein Standort',
					latitude: roundCoordinate(coords.latitude),
					longitude: roundCoordinate(coords.longitude)
				}),
			(error) => resolve(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'),
			{ maximumAge: 600_000, timeout: 10_000 }
		);
	});
}
