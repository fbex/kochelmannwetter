/** Radar adapter for Bright Sky, see docs/apis/bright-sky.md. */
import { request, roundCoordinate, type Fetch } from './http.ts';
import type { Place, Radar, RadarFrame, RadarResult } from './types.ts';

const RADAR_URL = 'https://api.brightsky.dev/radar';

const MINUTE = 60_000;
const STEP = 5 * MINUTE;
const LOOK_BACK = 60 * MINUTE;
const LOOK_AHEAD = 120 * MINUTE;
/** Metres to each side of the place. */
const DISTANCE = 250_000;
/** The images are much larger than a forecast and take their time on a weak connection. */
const TIMEOUT = 30_000;

interface RadarResponse {
	radar: {
		timestamp: string;
		/** Ends with the time of the measurement that a forecast starts from. */
		source: string;
		/** Deflated grid of 16-bit integers in base64, in 0.01 mm per 5 minutes. */
		precipitation_5: string;
	}[];
	/** Corners in the order north-west, south-west, south-east, north-east. */
	geometry: { coordinates: [longitude: number, latitude: number][] };
	/** First and last row and column in the full grid: top, left, bottom, right. */
	bbox: [number, number, number, number];
	latlon_position: { x: number; y: number };
}

/** Never throws except on abort. */
export async function fetchRadar(
	place: Pick<Place, 'latitude' | 'longitude' | 'countryCode'>,
	{
		now = Date.now(),
		fetch = globalThis.fetch,
		signal
	}: { now?: number; fetch?: Fetch; signal?: AbortSignal } = {}
): Promise<RadarResult> {
	if (place.countryCode && place.countryCode !== 'DE') return { status: 'not-covered' };

	const url = new URL(RADAR_URL);
	url.search = new URLSearchParams({
		lat: String(roundCoordinate(place.latitude)),
		lon: String(roundCoordinate(place.longitude)),
		distance: String(DISTANCE),
		date: new Date(Math.floor(now / STEP) * STEP - LOOK_BACK).toISOString(),
		last_date: new Date(now + LOOK_AHEAD).toISOString()
	}).toString();

	try {
		const response = await request(url, fetch, signal, TIMEOUT);
		if (response.status === 400 && (await response.text()).includes('outside the radar')) {
			return { status: 'not-covered' };
		}
		if (!response.ok) return { status: 'unavailable' };
		return { status: 'ok', radar: await toRadar((await response.json()) as RadarResponse) };
	} catch (error) {
		if (signal?.aborted) throw error;
		return { status: 'unavailable' };
	}
}

export async function toRadar(response: RadarResponse): Promise<Radar> {
	const [top, left, bottom, right] = response.bbox;
	const columns = right - left + 1;
	const rows = bottom - top + 1;
	const { bounds, height, sources } = reprojection(response);

	const frames: RadarFrame[] = [];
	for (const { timestamp, source, precipitation_5 } of response.radar) {
		const raw = await inflate(precipitation_5);
		if (raw.length !== columns * rows) throw new Error('The radar grid has an unexpected size');
		const time = Date.parse(timestamp);
		frames.push({
			time,
			forecast: time > Date.parse(source.slice(source.lastIndexOf('::') + 2)),
			rate: rateNear(raw, columns, rows, response.latlon_position),
			grid: resample(raw, columns, sources)
		});
	}
	if (frames.length === 0) throw new Error('The radar response is empty');
	return { bounds, width: columns, height, frames };
}

async function inflate(base64: string): Promise<Uint16Array> {
	const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
	return new Uint16Array(await new Response(stream).arrayBuffer());
}

/** 0.01 mm in 5 minutes are 0.12 mm/h. */
const HUNDREDTHS_PER_UNIT = 12;

/** Average of 3 × 3 km in mm/h: the place is rounded and a single pixel jumps too much. */
function rateNear(
	raw: Uint16Array,
	columns: number,
	rows: number,
	{ x, y }: { x: number; y: number }
): number {
	let sum = 0;
	let count = 0;
	for (let row = Math.round(y) - 1; row <= Math.round(y) + 1; row++) {
		for (let column = Math.round(x) - 1; column <= Math.round(x) + 1; column++) {
			if (row < 0 || row >= rows || column < 0 || column >= columns) continue;
			sum += raw[row * columns + column];
			count++;
		}
	}
	return count === 0 ? 0 : ((sum / count) * HUNDREDTHS_PER_UNIT) / 100;
}

/*
 * The radar grid is a polar stereographic projection on the WGS 84 ellipsoid with squares of 1 km.
 * The constants come from the proj string in the documentation of Bright Sky, the formulas from
 * Snyder, "Map Projections: A Working Manual", pages 160 to 162.
 */
const RADIUS = 6_378_137;
const ECCENTRICITY = Math.sqrt(1 - (6_356_752.3142451802 / RADIUS) ** 2);
const TRUE_SCALE_LATITUDE = Math.PI / 3;
const CENTRAL_LONGITUDE = 10;
const FALSE_EASTING = 543_196.83521776402;
const FALSE_NORTHING = 3_622_588.8619310018;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

const snyderT = (latitude: number) => {
	const sine = ECCENTRICITY * Math.sin(latitude);
	return Math.tan(Math.PI / 4 - latitude / 2) / ((1 - sine) / (1 + sine)) ** (ECCENTRICITY / 2);
};

const SCALE =
	(RADIUS * Math.cos(TRUE_SCALE_LATITUDE)) /
	Math.sqrt(1 - (ECCENTRICITY * Math.sin(TRUE_SCALE_LATITUDE)) ** 2) /
	snyderT(TRUE_SCALE_LATITUDE);

/** Position in the full radar grid. Whole numbers are the centres of the pixels. */
export function toRadarPixel(latitude: number, longitude: number): { x: number; y: number } {
	const distance = SCALE * snyderT(radians(latitude));
	const angle = radians(longitude - CENTRAL_LONGITUDE);
	return {
		x: (distance * Math.sin(angle) + FALSE_EASTING) / 1000,
		y: (distance * Math.cos(angle) - FALSE_NORTHING) / 1000
	};
}

const mercatorY = (latitude: number) => Math.asinh(Math.tan(radians(latitude)));
const latitudeFrom = (y: number) => (Math.atan(Math.sinh(y)) * 180) / Math.PI;

/**
 * Finds the source position for every pixel of a Web Mercator grid. The new grid is the rectangle
 * that lies inside the slightly rotated radar grid, so that it holds no pixels without data.
 */
function reprojection({ geometry, bbox }: RadarResponse) {
	const [northWest, southWest, southEast, northEast] = geometry.coordinates;
	const [top, left, bottom, right] = bbox;
	const west = Math.max(northWest[0], southWest[0]);
	const east = Math.min(northEast[0], southEast[0]);
	const north = Math.min(northWest[1], northEast[1]);
	// Parallels are curved in the radar grid and reach furthest down at the central longitude.
	const lowest = Math.min(Math.max(CENTRAL_LONGITUDE, west), east);
	let south = Math.max(southWest[1], southEast[1]);
	while (south < north && toRadarPixel(south, lowest).y > bottom) south += 0.01;

	const width = right - left + 1;
	const yNorth = mercatorY(north);
	const ySouth = mercatorY(south);
	const height = Math.round((width * (yNorth - ySouth)) / radians(east - west));

	const sources = new Float32Array(width * height * 2);
	for (let row = 0, i = 0; row < height; row++) {
		const latitude = latitudeFrom(yNorth + ((row + 0.5) / height) * (ySouth - yNorth));
		for (let column = 0; column < width; column++) {
			const longitude = west + ((column + 0.5) / width) * (east - west);
			const { x, y } = toRadarPixel(latitude, longitude);
			sources[i++] = Math.min(Math.max(x - left, 0), right - left);
			sources[i++] = Math.min(Math.max(y - top, 0), bottom - top);
		}
	}
	return { bounds: { west, south, east, north }, height, sources };
}

/** Reads the radar grid at the given positions, interpolated between the four nearest pixels. */
function resample(raw: Uint16Array, columns: number, sources: Float32Array): Uint16Array {
	const grid = new Uint16Array(sources.length / 2);
	const lastRow = raw.length / columns - 1;
	for (let i = 0; i < grid.length; i++) {
		const x = sources[2 * i];
		const y = sources[2 * i + 1];
		const column = Math.floor(x);
		const row = Math.floor(y);
		const right = Math.min(column + 1, columns - 1) - column;
		const below = (Math.min(row + 1, lastRow) - row) * columns;
		const index = row * columns + column;
		const upper = raw[index] + (raw[index + right] - raw[index]) * (x - column);
		const lower =
			raw[index + below] + (raw[index + below + right] - raw[index + below]) * (x - column);
		grid[i] = (upper + (lower - upper) * (y - row)) * HUNDREDTHS_PER_UNIT;
	}
	return grid;
}
