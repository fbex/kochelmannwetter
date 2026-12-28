/** Colours of the temperatures, from deep frost to heat. One scale for all drawings. */
const SCALE: [temperature: number, lightness: number, chroma: number, hue: number][] = [
	[-15, 0.56, 0.19, 292],
	[-5, 0.6, 0.18, 268],
	[2, 0.68, 0.15, 238],
	[8, 0.74, 0.13, 195],
	[14, 0.79, 0.15, 148],
	[20, 0.82, 0.165, 92],
	[26, 0.74, 0.18, 56],
	[33, 0.63, 0.22, 27]
];

/** Mixed in Oklch, so that the steps look even and no mixture turns grey. */
export function temperatureColor(temperature: number): string {
	const next = SCALE.findIndex(([limit]) => temperature <= limit);
	const to = next === -1 ? SCALE.length - 1 : next;
	const from = Math.max(to - 1, 0);
	const [start, end] = [SCALE[from], SCALE[to]];
	const weight = next === -1 || from === to ? 1 : (temperature - start[0]) / (end[0] - start[0]);
	const [, lightness, chroma, hue] = start.map((value, i) => value + (end[i] - value) * weight);
	return `oklch(${lightness.toFixed(3)} ${chroma.toFixed(3)} ${hue.toFixed(1)})`;
}
