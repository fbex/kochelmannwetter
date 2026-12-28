import { WeatherError } from './types.ts';

export type Fetch = typeof globalThis.fetch;

/** Without a limit, a weak connection would keep the app waiting for minutes. */
const TIMEOUT = 10_000;

/** Fetches a URL and turns network failures into a WeatherError. Aborts by the caller are passed through. */
export async function request(
	url: URL,
	fetch: Fetch,
	signal?: AbortSignal,
	limit = TIMEOUT
): Promise<Response> {
	const timeout = AbortSignal.timeout(limit);
	try {
		return await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
	} catch (cause) {
		if (signal?.aborted) throw cause;
		throw new WeatherError('network', `Could not reach ${url.host}`, { cause });
	}
}

/** Two decimals are about one kilometre: precise enough for weather, vague enough for privacy. */
export const roundCoordinate = (value: number): number => Math.round(value * 100) / 100;
