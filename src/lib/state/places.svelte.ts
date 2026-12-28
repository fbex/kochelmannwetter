import type { Place } from '../weather/types.ts';
import { forgetForecast } from './forecasts.ts';
import { load, save } from './storage.ts';

/** Id of the place that comes from the device's location. */
export const HERE_ID = 'here';

export function isPlace(value: unknown): value is Place {
	if (typeof value !== 'object' || value === null) return false;
	const place = value as Partial<Place>;
	return (
		typeof place.id === 'string' &&
		typeof place.name === 'string' &&
		Number.isFinite(place.latitude) &&
		Number.isFinite(place.longitude)
	);
}

const isPlaceList = (value: unknown): value is Place[] =>
	Array.isArray(value) && value.every(isPlace);

/** Favourites and the selected place, kept in local storage. */
export class Places {
	favourites = $state.raw<Place[]>([]);
	selected = $state.raw<Place | null>(null);

	/** The selected place always has a tab, even if it is not a favourite. */
	readonly tabs: Place[] = $derived(
		this.selected && !this.favourites.some(({ id }) => id === this.selected?.id)
			? [this.selected, ...this.favourites]
			: this.favourites
	);

	readonly selectedIsFavourite: boolean = $derived(
		this.favourites.some(({ id }) => id === this.selected?.id)
	);

	restore(): void {
		this.favourites = load('favourites', isPlaceList) ?? [];
		this.selected = load('selected', isPlace) ?? this.favourites.at(0) ?? null;
	}

	select(place: Place): void {
		// "Mein Standort" can be somewhere else next time, so its forecast must not outlive it.
		if (place !== this.selected) forgetForecast(HERE_ID);
		this.selected = place;
		save('selected', place);
	}

	toggleFavourite(): void {
		const place = this.selected;
		if (!place || place.id === HERE_ID) return;
		this.favourites = this.selectedIsFavourite
			? this.favourites.filter(({ id }) => id !== place.id)
			: [...this.favourites, place];
		save('favourites', this.favourites);
	}
}
