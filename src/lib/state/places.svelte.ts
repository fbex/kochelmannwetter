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

/** Favourites and the chosen place, kept in local storage. */
export class Places {
	favourites = $state.raw<Place[]>([]);
	/** The place that the user has chosen in the app. */
	#chosen = $state.raw<Place | null>(null);
	/** A place opened by its address. It is not stored, so it does not replace the user's own. */
	#visited = $state.raw<Place | null>(null);

	readonly selected: Place | null = $derived(this.#visited ?? this.#chosen);

	/** The visited and the chosen place always have a tab, even if they are no favourites. */
	readonly tabs: Place[] = $derived([
		...[this.#visited, this.#chosen].filter(
			(place): place is Place =>
				place !== null && !this.favourites.some(({ id }) => id === place.id)
		),
		...this.favourites
	]);

	readonly selectedIsFavourite: boolean = $derived(
		this.favourites.some(({ id }) => id === this.selected?.id)
	);

	restore(): void {
		this.favourites = load('favourites', isPlaceList) ?? [];
		this.#chosen = load('selected', isPlace) ?? this.favourites.at(0) ?? null;
	}

	select(place: Place): void {
		// "Mein Standort" can be somewhere else next time, so its forecast must not outlive it.
		if (place !== this.#chosen) forgetForecast(HERE_ID);
		this.#chosen = place;
		this.#visited = null;
		save('selected', place);
	}

	/** A place that is already on this device, so that its address also works without a network. */
	find(id: string): Place | null {
		return this.tabs.find((place) => place.id === id) ?? null;
	}

	/** Back to the place that the user has chosen. */
	leave(): void {
		this.#visited = null;
	}

	/** Shows a place without storing it. */
	visit(place: Place): void {
		this.#visited = place.id === this.#chosen?.id ? null : place;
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
