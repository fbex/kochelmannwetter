/** Ordered dithering to the 216 colours that every browser of the nineties could show. */

/** Distance between two of the six levels of a colour channel. */
const STEP = 51;
/** Dithering mixes neighbouring colours, which greys them. This makes up for it. */
const SATURATION = 1.45;
const SIZE = 8;
// prettier-ignore
const BAYER = [
	0, 32, 8, 40, 2, 34, 10, 42,
	48, 16, 56, 24, 50, 18, 58, 26,
	12, 44, 4, 36, 14, 46, 6, 38,
	60, 28, 52, 20, 62, 30, 54, 22,
	3, 35, 11, 43, 1, 33, 9, 41,
	51, 19, 59, 27, 49, 17, 57, 25,
	15, 47, 7, 39, 13, 45, 5, 37,
	63, 31, 55, 23, 61, 29, 53, 21
];

const cell = (x: number, y: number) => (y % SIZE) * SIZE + (x % SIZE);

/** From 0 to 1. A value that is higher than the threshold of its pixel is rounded up. */
export const threshold = (x: number, y: number): number => (BAYER[cell(x, y)] + 0.5) / BAYER.length;

/** The nearest level of a channel, from 0 to 255. */
export const level = (value: number, at: number): number =>
	Math.min(255, Math.max(0, Math.floor(value / STEP + at) * STEP));

/** One table per cell of the pattern, because the sky has many pixels. */
const TABLES = BAYER.map((_, i) =>
	Uint8ClampedArray.from({ length: 256 }, (_, value) =>
		level(value, threshold(i % SIZE, Math.floor(i / SIZE)))
	)
);

export type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>;

export function dither({ data, width, height }: Pixels): void {
	for (let y = 0, i = 0; y < height; y++) {
		for (let x = 0; x < width; x++, i += 4) {
			const table = TABLES[cell(x, y)];
			const grey = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
			for (let channel = i; channel < i + 3; channel++) {
				const value = Math.round(grey + (data[channel] - grey) * SATURATION);
				data[channel] = table[Math.min(255, Math.max(0, value))];
			}
		}
	}
}

export function ditherCanvas(canvas: HTMLCanvasElement): void {
	const context = canvas.getContext('2d');
	if (!context) return;
	const image = context.getImageData(0, 0, canvas.width, canvas.height);
	dither(image);
	context.putImageData(image, 0, 0);
}

/** The passes of an interlaced GIF: every row stands for this many rows. */
const PASSES = [8, 4, 2, 1];

/**
 * The row that is shown in place of row `y` while a picture loads, null as long as there is none.
 * `progress` goes from 0 to 1.
 */
export function interlacedRow(y: number, height: number, progress: number): number | null {
	if (progress >= 1) return y;
	const position = progress * PASSES.length;
	const pass = Math.floor(position);
	const isDone = y < (position - pass) * height;
	if (pass === 0 && !isDone) return null;
	const rows = PASSES[isDone ? pass : pass - 1];
	return y - (y % rows);
}
