import { fetchRadar, type Place, type RadarResult } from '../weather/index.ts';

/** The radar measures every five minutes. */
const MAX_AGE = 5 * 60_000;

/** Radar images for one place, loaded while the radar is open. */
export class RadarImages {
	/** Null while loading for the first time. */
	result = $state.raw<RadarResult | null>(null);

	readonly #place: Place;
	readonly #controller = new AbortController();
	#loading = false;
	#requestedAt = 0;

	constructor(place: Place) {
		this.#place = place;
	}

	async load(): Promise<void> {
		if (this.#loading) return;
		this.#loading = true;
		this.#requestedAt = Date.now();
		if (this.result?.status !== 'ok') this.result = null;
		try {
			const result = await fetchRadar(this.#place, { signal: this.#controller.signal });
			// Old images beat none. The user interface says how old they are.
			if (result.status === 'ok' || this.result?.status !== 'ok') this.result = result;
		} catch {
			// Only rejects when aborted.
		} finally {
			this.#loading = false;
		}
	}

	refresh(): void {
		if (Date.now() - this.#requestedAt >= MAX_AGE) void this.load();
	}

	cancel(): void {
		this.#controller.abort();
	}
}
