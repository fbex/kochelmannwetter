/** Adapter for the air quality service of Open-Meteo, see docs/apis/open-meteo.md. */
import { request, roundCoordinate, type Fetch } from './http.ts';
import type { AirQualityResult, Place, Pollen, PollenKind } from './types.ts';

const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

/**
 * Daily means in grains/m³ from which a kind counts as in season and at its peak, as defined by the
 * European Academy of Allergy and Clinical Immunology.
 */
const POLLEN: Record<PollenKind, { variable: PollenVariable; season: number; peak: number }> = {
	alder: { variable: 'alder_pollen', season: 10, peak: 100 },
	birch: { variable: 'birch_pollen', season: 10, peak: 100 },
	grass: { variable: 'grass_pollen', season: 3, peak: 50 },
	mugwort: { variable: 'mugwort_pollen', season: 10, peak: 100 },
	olive: { variable: 'olive_pollen', season: 10, peak: 100 },
	ragweed: { variable: 'ragweed_pollen', season: 3, peak: 50 }
};
const KINDS = Object.keys(POLLEN) as PollenKind[];

type PollenVariable = `${PollenKind}_pollen`;

interface AirQualityResponse {
	current: { european_aqi: number | null };
	/** The 24 hours of today at the place. */
	hourly: Record<PollenVariable, (number | null)[]>;
}

/** Never rejects unless the caller aborts, because the forecast is useful without it. */
export async function fetchAirQuality(
	place: Pick<Place, 'latitude' | 'longitude'>,
	{ fetch = globalThis.fetch, signal }: { fetch?: Fetch; signal?: AbortSignal } = {}
): Promise<AirQualityResult> {
	const url = new URL(AIR_QUALITY_URL);
	url.search = new URLSearchParams({
		latitude: String(roundCoordinate(place.latitude)),
		longitude: String(roundCoordinate(place.longitude)),
		timezone: 'auto',
		forecast_days: '1',
		current: 'european_aqi',
		hourly: KINDS.map((kind) => POLLEN[kind].variable).join()
	}).toString();
	try {
		const response = await request(url, fetch, signal);
		if (!response.ok) return { status: 'unavailable' };
		return toAirQuality((await response.json()) as AirQualityResponse);
	} catch (error) {
		if (signal?.aborted) throw error;
		return { status: 'unavailable' };
	}
}

export function toAirQuality({ current, hourly }: AirQualityResponse): AirQualityResult {
	if (!Number.isFinite(current.european_aqi)) return { status: 'unavailable' };
	const pollen = KINDS.flatMap((kind): (Pollen & { load: number })[] => {
		const { variable, season, peak } = POLLEN[kind];
		const mean = average(hourly[variable]);
		if (mean < season) return [];
		return [{ kind, level: mean < peak ? 'moderate' : 'high', load: mean / peak }];
	});
	return {
		status: 'ok',
		index: current.european_aqi!,
		pollen: pollen.sort((a, b) => b.load - a.load).map(({ kind, level }) => ({ kind, level }))
	};
}

/** Zero without any values, which is the case outside of Europe. */
function average(values: (number | null)[]): number {
	const known = values.filter((value) => value !== null);
	return known.reduce((sum, value) => sum + value, 0) / Math.max(known.length, 1);
}
