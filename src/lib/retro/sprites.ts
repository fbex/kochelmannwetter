/** Everything in the retro look that is drawn by hand on a grid of pixels. */
import { isSnow, isWet } from '#lib/weather/conditions.ts';
import type { Condition } from '#lib/weather/types.ts';
import type { FrogMood } from './mood.ts';

type Context = CanvasRenderingContext2D;
/** Only colours that a display with 256 colours shows without dithering. */
const INK: Record<string, string> = {
	K: '#003300',
	G: '#33cc33',
	D: '#009933',
	L: '#99ff66',
	Y: '#ffffcc',
	W: '#ffffff',
	B: '#000000',
	R: '#ff0033',
	P: '#990033',
	S: '#99cccc',
	T: '#669999',
	C: '#336699',
	O: '#ff9900',
	U: '#ffff00',
	M: '#3333cc',
	N: '#9999ff'
};

/** One picture on a pixel grid. `frame` counts up while it moves. */
export interface Sprite {
	width: number;
	height: number;
	draw: (context: Context, frame: number) => void;
}

/** Draws rows of letters. Each letter is a colour of INK, a dot stays empty. */
function stamp(
	context: Context,
	rows: string[],
	x: number,
	y: number,
	swap: Record<string, string> = {}
) {
	rows.forEach((row, j) => {
		for (let i = 0; i < row.length; i++) {
			const key = row[i];
			if (key === '.') continue;
			context.fillStyle = swap[key] ?? INK[key];
			context.fillRect(x + i, y + j, 1, 1);
		}
	});
}
const mirror = (half: string[]) => half.map((row) => row + [...row].reverse().join(''));

export const FROG_WIDTH = 26;
export const FROG_HEIGHT = 20;

// The frog is symmetrical, so these are its left halves.
const HEAD = mirror([
	'...KKKKK.....',
	'..KGGGGGK....',
	'.KGGWWWGGK...',
	'.KGWWBBWGKKKK',
	'.KGWWBBWGLLLL',
	'.KGGWWWGGGGGG',
	'.KGGGGGGGGGGG',
	'KGGGGGGGGGGKG',
	'KGKGGGGGGGGGG',
	'KGGKKGGGGGGGG',
	'.KGGGKKKKKKKK'
]);
const BODY = mirror([
	'..KGGGLLYYYYY',
	'..KKGGLYYYYYY',
	'.KGGKGLYYYYYY',
	'KGGGGKGLYYYYY',
	'KGGDGKGLYYYYY',
	'KGGDGGKGLYYYY',
	'KKGGDGKGGLLLL',
	'KGGGGGGKKKKKK',
	'KKKKKKKK.....'
]);

/** x and y are the upper left corner of the frog itself, the umbrella and the cap reach beyond. */
export function drawFrog(
	context: Context,
	x: number,
	y: number,
	mood: Partial<FrogMood>,
	tick = 0
) {
	stamp(context, HEAD, x, y);
	stamp(context, BODY, x, y + HEAD.length);
	if (tick % 44 < 2 || mood.asleep)
		for (const ex of [2, 17]) {
			context.fillStyle = INK.G;
			context.fillRect(x + ex, y + 2, 7, 4);
			context.fillStyle = INK.K;
			context.fillRect(x + ex + 1, y + 4, 5, 1);
		}
	if (mood.sunglasses) {
		context.fillStyle = INK.B;
		context.fillRect(x + 1, y + 2, 24, 1);
		context.fillRect(x + 2, y + 3, 8, 3);
		context.fillRect(x + 16, y + 3, 8, 3);
		context.fillRect(x + 3, y + 6, 6, 1);
		context.fillRect(x + 17, y + 6, 6, 1);
		context.fillStyle = INK.W;
		for (const g of [4, 18]) {
			context.fillRect(x + g, y + 3, 2, 1);
			context.fillRect(x + g - 1, y + 4, 1, 1);
		}
	}
	if (mood.scarf) {
		context.fillStyle = INK.P;
		context.fillRect(x + 2, y + 11, 22, 4);
		context.fillStyle = INK.R;
		context.fillRect(x + 3, y + 11, 20, 3);
		context.fillRect(x + 17, y + 14, 4, 5);
		context.fillStyle = INK.W;
		for (let i = 5; i < 22; i += 5) context.fillRect(x + i, y + 11, 2, 3);
		context.fillRect(x + 17, y + 16, 4, 1);
		context.fillStyle = INK.P;
		context.fillRect(x + 21, y + 14, 1, 5);
	}
	if (mood.umbrella) drawUmbrella(context, x + 13, y - 11);
	if (mood.asleep && !mood.umbrella) {
		for (let i = 0; i < 8; i++) {
			context.fillStyle = i % 4 < 2 ? INK.M : INK.N;
			context.fillRect(x + 7 + i, y - i + 2, 14 - Math.round(i * 1.2), 1);
		}
		context.fillStyle = INK.W;
		context.fillRect(x + 6, y + 2, 15, 2);
		context.fillRect(x + 18, y - 6, 4, 4);
	}
	if (mood.asleep) {
		const z = Math.floor(tick / 8) % 3;
		for (let i = 0; i <= z; i++)
			stamp(context, ['WWWW', '..W.', '.W..', 'WWWW'], x + 27 + i * 5, y + 1 - i * 6);
	}
}

function drawUmbrella(context: Context, cx: number, y: number) {
	const R = 19;
	for (let i = -R; i <= R; i++) {
		const top = Math.round(12 - 12 * Math.sqrt(1 - (i / (R + 0.5)) ** 2));
		const seg = Math.floor((i + R) / 7.8);
		const scallop = Math.round(2 * Math.abs(Math.cos(((i + R) / 7.8) * Math.PI)));
		context.fillStyle = seg % 2 ? INK.W : INK.R;
		context.fillRect(cx + i, y - 3 + top, 1, 10 - top + scallop);
		context.fillStyle = INK.P;
		context.fillRect(cx + i, y - 4 + top, 1, 1);
	}
	context.fillStyle = INK.B;
	context.fillRect(cx, y - 6, 1, 3);
	context.fillRect(cx + 14, y + 6, 1, 19);
	context.fillRect(cx + 11, y + 25, 4, 1);
	context.fillRect(cx + 11, y + 23, 1, 2);
}

/** Three of them danced on the first page, although not as frogs. */
function drawDancer(context: Context, frame: number) {
	const left = frame % 4 < 2,
		low = frame % 2;
	const x = 4 + (left ? -1 : 1),
		y = 5 + low;
	// Wide trousers in gold.
	for (let i = 0; i < 9; i++) {
		const w = [16, 18, 20, 20, 20, 18, 16, 14, 14][i];
		const s = left ? -Math.floor(i / 4) : Math.floor(i / 4);
		context.fillStyle = INK.O;
		context.fillRect(17 - w / 2 + s, 20 + i, w, 1);
		context.fillStyle = INK.U;
		context.fillRect(17 - w / 2 + s + 2, 20 + i, 3, 1);
		context.fillRect(17 + 3 + s, 20 + i, 3, 1);
		if (i > 5 - low) context.clearRect(15 + s, 20 + i, 4, 1);
	}
	context.fillStyle = INK.D;
	context.fillRect(8 - (left ? 2 : 0), 29, 8, 1);
	context.fillRect(18 + (left ? 0 : 2), 29, 8, 1);
	stamp(context, HEAD, x, y);
	context.fillStyle = INK.K;
	context.fillRect(x + 4, y + 11, 18, 5);
	context.fillStyle = INK.G;
	context.fillRect(x + 5, y + 11, 16, 4);
	context.fillStyle = INK.Y;
	context.fillRect(x + 8, y + 11, 10, 4);
	const arm = (side: number, up: boolean) => {
		for (let i = 0; i < 7; i++) {
			const ax = side < 0 ? x + 3 - Math.min(i, 5) : x + 20 + Math.min(i, 5);
			const ay = up ? y + 12 - Math.round(i * 1.9) : y + 12 + Math.round(i * 0.5);
			context.fillStyle = INK.K;
			context.fillRect(ax - 1, ay - 1, 5, 4);
		}
		for (let i = 0; i < 7; i++) {
			const ax = side < 0 ? x + 3 - Math.min(i, 5) : x + 20 + Math.min(i, 5);
			const ay = up ? y + 12 - Math.round(i * 1.9) : y + 12 + Math.round(i * 0.5);
			context.fillStyle = INK.G;
			context.fillRect(ax, ay, 3, 2);
		}
	};
	arm(left ? -1 : 1, true);
	arm(left ? 1 : -1, false);
	context.fillStyle = '#ff0099';
	context.fillRect(x + 1, y + 2, 24, 1);
	context.fillRect(x + 2, y + 3, 8, 3);
	context.fillRect(x + 16, y + 3, 8, 3);
	context.fillStyle = INK.W;
	context.fillRect(x + 4, y + 3, 2, 1);
	context.fillRect(x + 18, y + 3, 2, 1);
}

const CLOUD = [
	'.......KKKK.........',
	'.....KKWWWWKK.......',
	'....KWWWWWWWWKKK....',
	'...KWWWWWWWWWWWWK...',
	'.KKWWWWWWWWWWWWWWK..',
	'KWWWWWWWWWWWWWWWWWK.',
	'KWWWWWWWWWWWWWWWWWSK',
	'KSWWWWWWWWWWWWWWWSSK',
	'.KSSSSWWWWWSSSSSSSK.',
	'..KKKKKKKKKKKKKKKK..'
];
const BOLT = ['...UU', '..UU.', '.UUUU', '...U.', '..U..', '.U...'];
const FLAKE = ['W.W', '.W.', 'W.W'];

function drawSun(context: Context, cx: number, cy: number, r: number, rays: boolean) {
	for (let j = -r; j <= r; j++)
		for (let i = -r; i <= r; i++) {
			const d = Math.hypot(i, j);
			if (d > r + 0.3) continue;
			context.fillStyle = d > r - 0.7 ? INK.O : i + j < -r * 0.5 ? INK.Y : INK.U;
			context.fillRect(cx + i, cy + j, 1, 1);
		}
	if (!rays) return;
	context.fillStyle = INK.O;
	for (const [a, b] of [
		[0, 1],
		[1, 0],
		[0, -1],
		[-1, 0],
		[0.71, 0.71],
		[-0.71, 0.71],
		[0.71, -0.71],
		[-0.71, -0.71]
	])
		for (let d = r + 2; d < r + 5; d++)
			context.fillRect(Math.round(cx + a * d), Math.round(cy + b * d), 1, 1);
}
function drawCondition(context: Context, condition: Condition) {
	const dark = ['heavy-rain', 'heavy-snow', 'thunderstorm'].includes(condition);
	const outline = { K: '#333366' };
	const heavy = dark ? { W: '#9999cc', S: '#666699', ...outline } : outline;
	if (condition === 'clear') return drawSun(context, 12, 12, 6, true);
	if (condition === 'mostly-clear') {
		drawSun(context, 10, 10, 6, true);
		return stamp(
			context,
			CLOUD.filter((_, i) => i % 3 !== 2),
			4,
			15,
			outline
		);
	}
	if (condition === 'partly-cloudy') {
		drawSun(context, 16, 8, 5, true);
		return stamp(context, CLOUD, 0, 10, outline);
	}
	if (condition === 'fog') {
		for (const [x, y, w] of [
			[3, 6, 14],
			[6, 10, 16],
			[1, 14, 17],
			[5, 18, 15]
		]) {
			context.fillStyle = '#333366';
			context.fillRect(x, y + 1, w, 1);
			context.fillStyle = '#9999cc';
			context.fillRect(x, y, w, 1);
			context.fillStyle = '#ffffff';
			context.fillRect(x + 2, y - 1, w - 5, 1);
		}
		return;
	}
	const wet = isWet(condition);
	stamp(context, CLOUD, 2, wet ? 2 : 7, heavy);
	if (!wet) return;
	if (condition === 'thunderstorm')
		return (stamp(context, BOLT, 10, 11), void stamp(context, ['UU', 'U.', 'U.'], 9, 17));
	const few = ['drizzle', 'light-rain', 'light-snow'].includes(condition);
	(few ? [6, 14] : [4, 10, 16]).forEach((x, i) => {
		if (isSnow(condition)) return stamp(context, FLAKE, x, 13 + (i % 2) * 5, { W: '#66ccff' });
		context.fillStyle = '#0099ff';
		for (let j = 0; j < (few ? 4 : 7); j++)
			context.fillRect(x + 2 - (j >> 1), 13 + j + (i % 2), 2, 1);
	});
}

const DIGITS: Record<string, string[]> = {
	'0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
	'1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
	'2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
	'3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
	'4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
	'5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
	'6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
	'7': ['#####', '....#', '...#.', '..#..', '..#..', '.#...', '.#...'],
	'8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
	'9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
	':': ['.....', '..#..', '.....', '.....', '.....', '..#..', '.....'],
	',': ['.....', '.....', '.....', '.....', '..#..', '..#..', '.#...'],
	'%': ['##...', '##..#', '...#.', '..#..', '.#...', '#..##', '...##'],
	'-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
	'?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..']
};
/** Green digits on drums, like the visitor counters of that time. */
function drawCounter(context: Context, text: string) {
	[...text].forEach((char, i) => {
		const x = i * 9;
		context.fillStyle = '#000';
		context.fillRect(x, 0, 9, 13);
		context.fillStyle = '#333';
		context.fillRect(x + 8, 0, 1, 13);
		DIGITS[char]?.forEach((row, j) =>
			[...row].forEach((dot, k) => {
				if (dot !== '#') return;
				context.fillStyle = j < 2 || j > 4 ? '#00cc33' : '#66ff66';
				context.fillRect(x + 1 + k, 3 + j, 1, 1);
			})
		);
		context.fillStyle = '#00330066';
		context.fillRect(x, 0, 8, 2);
		context.fillRect(x, 11, 8, 2);
	});
}

/** A rotating beacon in two frames. */
function drawSiren(context: Context, frame: number) {
	for (let j = 0; j < 12; j++) {
		const half = Math.round(6.5 * Math.min(1, Math.sqrt((j + 1) / 5)));
		for (let i = -half; i < half; i++) {
			const lit = frame % 2 ? i < 0 : i >= 0;
			context.fillStyle =
				i === -half || i === half - 1 || j === 0
					? '#660000'
					: lit
						? Math.abs(i) < 4 && j > 3 && j < 8
							? '#ffffff'
							: '#ff3333'
						: '#990000';
			context.fillRect(10 + i, 4 + j, 1, 1);
		}
	}
	context.fillStyle = '#333333';
	context.fillRect(2, 16, 16, 3);
	context.fillStyle = '#999999';
	context.fillRect(3, 16, 14, 1);
	context.fillStyle = '#ff0000';
	const side = frame % 2 ? 0 : 17;
	for (const y of [3, 8, 13]) context.fillRect(side, y, 3, 1);
	context.fillRect(frame % 2 ? 4 : 13, 0, 1, 2);
}

const GLYPHS = {
	search: [
		'.KKKK....',
		'K....K...',
		'K....K...',
		'K....K...',
		'K....K...',
		'.KKKKK...',
		'.....KK..',
		'......KK.',
		'.......KK'
	],
	star: [
		'....K....',
		'....K....',
		'...KUK...',
		'KKKKUKKKK',
		'.KUUUUUK.',
		'..KUUUK..',
		'..KUKUK..',
		'.KUK.KUK.',
		'.KK...KK.'
	],
	pause: [
		'.........',
		'.KKK.KKK.',
		'.KKK.KKK.',
		'.KKK.KKK.',
		'.KKK.KKK.',
		'.KKK.KKK.',
		'.KKK.KKK.',
		'.KKK.KKK.',
		'.........'
	],
	play: [
		'..K......',
		'..KK.....',
		'..KKK....',
		'..KKKK...',
		'..KKKKK..',
		'..KKKK...',
		'..KKK....',
		'..KK.....',
		'..K......'
	],
	moon: [
		'...KKK...',
		'..KKK....',
		'.KKK.....',
		'.KKK.....',
		'.KKK.....',
		'.KKKK...K',
		'..KKKKKKK',
		'...KKKKK.',
		'.........'
	],
	sun: [
		'....K....',
		'.K.....K.',
		'...KKK...',
		'..KKKKK..',
		'K.KKKKK.K',
		'..KKKKK..',
		'...KKK...',
		'.K.....K.',
		'....K....'
	]
};

/** Symbols for buttons. An empty star is not a favourite yet. */
export const glyph = (name: keyof typeof GLYPHS, filled = false): Sprite => ({
	width: 9,
	height: 9,
	draw: (context) =>
		stamp(context, GLYPHS[name], 0, 0, { K: '#000000', U: filled ? '#ffcc00' : '#ffffff' })
});

export const frog: Sprite = {
	width: FROG_WIDTH,
	height: FROG_HEIGHT,
	draw: (context) => drawFrog(context, 0, 0, {}, 5)
};
export const dancer: Sprite = { width: 34, height: 30, draw: drawDancer };
export const siren: Sprite = { width: 20, height: 20, draw: drawSiren };
export const conditionIcon = (condition: Condition): Sprite => ({
	width: 24,
	height: 24,
	draw: (context) => drawCondition(context, condition)
});
export const counter = (text: string): Sprite => ({
	width: text.length * 9,
	height: 13,
	draw: (context) => drawCounter(context, text)
});
