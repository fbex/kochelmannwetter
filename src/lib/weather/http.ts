import { WeatherError } from './types.ts';

export type Fetch = typeof globalThis.fetch;

/** Fetches a URL and turns network failures into a WeatherError. Aborts are passed through. */
export async function request(url: URL, fetch: Fetch, signal?: AbortSignal): Promise<Response> {
	try {
		return await fetch(url, { signal });
	} catch (cause) {
		if (signal?.aborted) throw cause;
		throw new WeatherError('network', `Could not reach ${url.host}`, { cause });
	}
}

/** Two decimals are about one kilometre: precise enough for weather, vague enough for privacy. */
export const roundCoordinate = (value: number): number => Math.round(value * 100) / 100;
