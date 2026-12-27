/** Colours of the precipitation, shared by the map, the timeline and the legend. */

interface Stop {
	/** In mm/h. */
	rate: number;
	light: Colour;
	dark: Colour;
}
type Colour = readonly [red: number, green: number, blue: number, alpha: number];

/** Stronger precipitation is darker on the light map and brighter on the dark one. */
const STOPS: Stop[] = [
	{ rate: 0.12, light: [143, 187, 232, 0], dark: [39, 79, 134, 0] },
	{ rate: 0.3, light: [143, 187, 232, 0.6], dark: [39, 79, 134, 0.6] },
	{ rate: 1, light: [84, 150, 220, 0.8], dark: [60, 124, 201, 0.78] },
	{ rate: 2.5, light: [23, 99, 198, 0.86], dark: [125, 180, 255, 0.86] },
	{ rate: 10, light: [66, 40, 158, 0.9], dark: [184, 156, 255, 0.92] },
	{ rate: 25, light: [148, 28, 150, 0.93], dark: [242, 130, 220, 0.95] },
	{ rate: 60, light: [222, 32, 112, 0.95], dark: [255, 214, 232, 0.97] }
];

/** Rate at the upper end of the scale, in mm/h. */
const MAX_RATE = 100;
const SOFTNESS = 0.1;

/** Position on a logarithmic scale from 0 to 1, because most precipitation is light. */
export const scalePosition = (rate: number): number =>
	Math.min(Math.log1p(rate / SOFTNESS) / Math.log1p(MAX_RATE / SOFTNESS), 1);

const rateAt = (position: number) =>
	Math.expm1(position * Math.log1p(MAX_RATE / SOFTNESS)) * SOFTNESS;

export function rateColour(rate: number, dark: boolean): Colour {
	const mode = dark ? 'dark' : 'light';
	const next = STOPS.findIndex((stop) => stop.rate > rate);
	if (next === 0) return STOPS[0][mode];
	if (next === -1) return STOPS[STOPS.length - 1][mode];
	const [from, to] = [STOPS[next - 1], STOPS[next]];
	const start = scalePosition(from.rate);
	const weight = (scalePosition(rate) - start) / (scalePosition(to.rate) - start);
	const mix = (channel: 0 | 1 | 2 | 3) =>
		from[mode][channel] + (to[mode][channel] - from[mode][channel]) * weight;
	return [mix(0), mix(1), mix(2), mix(3)];
}

export const cssColour = ([red, green, blue, alpha]: Colour): string =>
	`rgb(${Math.round(red)} ${Math.round(green)} ${Math.round(blue)} / ${alpha.toFixed(2)})`;

/** The scale as 256 RGBA pixels for the graphics card. */
export function scalePixels(dark: boolean): Uint8Array {
	const pixels = new Uint8Array(256 * 4);
	for (let i = 0; i < 256; i++) {
		const [red, green, blue, alpha] = rateColour(rateAt(i / 255), dark);
		pixels.set([red, green, blue, alpha * 255], i * 4);
	}
	return pixels;
}

/** Rates in hundredths of mm/h as positions on the scale from 0 to 255. */
export function encodeGrid(grid: Uint16Array): Uint8Array {
	return Uint8Array.from(grid, (value) => ENCODED[Math.min(value, ENCODED.length - 1)]);
}
const ENCODED = Uint8Array.from({ length: MAX_RATE * 100 + 1 }, (_, value) =>
	Math.round(scalePosition(value / 100) * 255)
);
