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
export function stamp(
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

const HAND = [
	'..KK.KK.KK',
	'.KGGKGGKGGK',
	'.KGGKGGKGGK',
	'.KGGGGGGGGK',
	'KGGGGGGGGK.',
	'KGGGKKKKK..',
	'KGGGK......',
	'KGGGK......'
];
const LEFT_HAND = HAND.map((row) => row.padEnd(11, '.'));
const RIGHT_HAND = LEFT_HAND.map((row) => [...row].reverse().join(''));

const ICE_CREAM = [
	'..RR..',
	'.RWRR.',
	'RWRRRR',
	'RRRRRR',
	'OOOOOO',
	'.OUOU.',
	'.UOUO.',
	'..OU..',
	'..UO..'
];

/** What happens to the frog at the moment, apart from the weather. */
export interface FrogAction {
	/** Counts up twelve times per second. */
	tick?: number;
	/** Hides its eyes from the lightning. */
	startled?: boolean;
	/** Height above the ground. */
	hop?: number;
}

/**
 * x and y are the upper left corner of the frog itself when it sits on the ground. Umbrella, cap,
 * scarf and pool reach beyond.
 */
export function drawFrog(
	context: Context,
	x: number,
	ground: number,
	mood: Partial<FrogMood>,
	{ tick = 0, startled = false, hop = 0 }: FrogAction = {}
) {
	const y = ground - hop;
	const fill = (color: string, dx: number, dy: number, width: number, height: number) => {
		context.fillStyle = INK[color];
		context.fillRect(x + dx, y + dy, width, height);
	};
	if (mood.pool) drawWater(context, x + 13, ground + 9, tick);
	if (startled) x += tick % 2;
	stamp(context, BODY, x, y + HEAD.length);
	// The wind comes from the right, like that in the sky, and pushes the head to the left.
	const body = x;
	if (mood.storm) x -= 1 + (Math.floor(tick / 5) % 2);
	stamp(context, HEAD, x, y);

	if (mood.thunder) {
		// It looks up, and its mouth trembles.
		for (const eye of [3, 18]) {
			fill('W', eye, 3, 5, 2);
			fill('B', eye + 1, 2, 3, 2);
		}
		fill('G', 2, 8, 22, 2);
		if (startled) fill('K', 11, 9, 4, 2);
		else for (let i = 0; i < 8; i++) fill('K', 9 + i, 9 + (((i + tick) >> 1) % 2), 1, 1);
	} else if (mood.storm && !mood.sunglasses) {
		// It squints against the wind.
		for (const eye of [2, 17]) {
			fill('G', eye, 2, 7, 1);
			fill('K', eye, 3, 7, 1);
			fill('G', eye, 5, 7, 1);
		}
	}
	if (tick % 44 < 2 || mood.asleep)
		for (const eye of [2, 17]) {
			fill('G', eye, 2, 7, 4);
			fill('K', eye + 1, 4, 5, 1);
		}
	if (mood.sunglasses) {
		fill('B', 1, 2, 24, 1);
		fill('B', 2, 3, 8, 3);
		fill('B', 16, 3, 8, 3);
		fill('B', 3, 6, 6, 1);
		fill('B', 17, 6, 6, 1);
		for (const g of [4, 18]) {
			fill('W', g, 3, 2, 1);
			fill('W', g - 1, 4, 1, 1);
		}
	}
	x = body;
	if (mood.scarf) {
		fill('P', 2, 11, 22, 4);
		fill('R', 3, 11, 20, 3);
		for (let i = 5; i < 22; i += 5) fill('W', i, 11, 2, 3);
		if (mood.storm) {
			for (let i = 0; i < SCARF_REACH; i++) {
				const wave = Math.round(1.6 * Math.sin(tick * 1.1 - i * 0.55) * Math.min(1, i / 5));
				fill(i % 5 > 2 ? 'W' : 'R', 2 - i, 10 + wave, 1, 4);
				fill('P', 2 - i, 14 + wave, 1, 1);
			}
		} else {
			fill('R', 17, 14, 4, 5);
			fill('W', 17, 16, 4, 1);
			fill('P', 21, 14, 1, 5);
		}
	}
	if (startled) {
		stamp(context, LEFT_HAND, x, y + 1, { G: INK.L });
		stamp(context, RIGHT_HAND, x + 15, y + 1, { G: INK.L });
	}
	if (mood.umbrella) {
		if (mood.storm) drawBrokenUmbrella(context, x + 27, y - 11, tick);
		else drawUmbrella(context, x + 13, y - 11);
	}
	if (mood.asleep && !mood.umbrella) {
		for (let i = 0; i < 8; i++)
			fill(i % 4 < 2 ? 'M' : 'N', 7 + i, 2 - i, 14 - Math.round(i * 1.2), 1);
		fill('W', 6, 2, 15, 2);
		fill('W', 18, -6, 4, 4);
	}
	if (mood.asleep) {
		const z = Math.floor(tick / 8) % 3;
		for (let i = 0; i <= z; i++)
			stamp(context, ['WWWW', '..W.', '.W..', 'WWWW'], x + 27 + i * 5, y + 1 - i * 6);
	}
	if (mood.pool) {
		// Every few seconds it licks the ice cream.
		const licks = tick % 50 > 40;
		if (licks) fill('R', 20, 8, 5, 2);
		stamp(context, ICE_CREAM, x + (licks ? 24 : 26), y + 2);
		stamp(context, ['KKKKK.', 'GGGGGK', 'GGGGGK', 'KKKKK.'], x + 22, y + 9);
		drawPool(context, x + 13, ground + 12);
	}
}

/** Length of the scarf in a storm. */
const SCARF_REACH = 15;
const POOL_RADIUS = 21;

/** Pixels to the left and right of the frog that have to stay on the screen. */
export function frogMargins(mood: FrogMood): [left: number, right: number] {
	if (mood.pool) return [9, 9];
	if (mood.storm) return [mood.scarf ? SCARF_REACH : 3, mood.umbrella ? 12 : 1];
	return [1, 1];
}

/** The far side of the pool, which lies behind the frog. */
function drawWater(context: Context, cx: number, y: number, tick: number) {
	for (let j = -4; j <= 5; j++) {
		const half = Math.round(POOL_RADIUS * Math.sqrt(1 - (j / 6) ** 2));
		context.fillStyle = '#006699';
		context.fillRect(cx - half, y + j, half * 2, 1);
		context.fillStyle = j < -2 ? '#ffff00' : '#33ccff';
		context.fillRect(cx - half + 1, y + j, half * 2 - 2, 1);
	}
	context.fillStyle = INK.W;
	for (let i = 0; i < 4; i++) {
		const side = i % 2 ? 1 : -1;
		const glint = (Math.floor(tick / 4) + i * 2) % 4;
		context.fillRect(cx + side * (14 + glint) - 1, y + i - 1, 3, 1);
	}
}

/** The near side: two inflated rings. */
function drawPool(context: Context, cx: number, y: number) {
	for (let ring = 0; ring < 2; ring++)
		for (let j = 0; j < 4; j++) {
			const half = POOL_RADIUS - (j === 0 || j === 3 ? 1 : 0) - ring;
			for (let i = -half; i < half; i++) {
				const edge = i === -half || i === half - 1 || (ring === 1 && j === 3);
				const blue = Math.floor((i + 24) / 6) % 2;
				context.fillStyle = edge
					? '#006699'
					: j === 1
						? INK.W
						: blue
							? j === 3
								? '#0066cc'
								: '#0099ff'
							: j === 3
								? '#ff9900'
								: '#ffff00';
				context.fillRect(cx + i, y + ring * 4 + j, 1, 1);
			}
		}
}

const UMBRELLA_RADIUS = 19;
/** Number of the coloured segment, counted from the left. */
const segment = (i: number) => (i + UMBRELLA_RADIUS) / 7.8;

function drawUmbrella(context: Context, cx: number, y: number) {
	const R = UMBRELLA_RADIUS;
	for (let i = -R; i <= R; i++) {
		const top = Math.round(12 - 12 * Math.sqrt(1 - (i / (R + 0.5)) ** 2));
		const scallop = Math.round(2 * Math.abs(Math.cos(segment(i) * Math.PI)));
		context.fillStyle = Math.floor(segment(i)) % 2 ? INK.W : INK.R;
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

/** Turned inside out by the wind. cx is the position of the stick. */
function drawBrokenUmbrella(context: Context, cx: number, y: number, tick: number) {
	const R = UMBRELLA_RADIUS - 2;
	const flap = Math.floor(tick / 2) % 2;
	context.fillStyle = INK.B;
	context.fillRect(cx, y + 8, 1, 17);
	context.fillRect(cx - 3, y + 25, 4, 1);
	context.fillRect(cx - 3, y + 23, 1, 2);
	for (let i = -R; i <= R; i++) {
		const side = Math.abs(i) / R;
		// The left half is pulled further up, the edges flutter.
		const rise = (i < 0 ? 10 : 8) * side ** 1.4 + (side > 0.6 ? flap : 0);
		const scallop = Math.round(2 * Math.abs(Math.cos(segment(i) * Math.PI)));
		const bottom = Math.round(y + 9 - rise);
		context.fillStyle = Math.floor(segment(i)) % 2 ? INK.W : INK.R;
		context.fillRect(cx + i, bottom - 5 - scallop, 1, 5 + scallop);
		context.fillStyle = INK.P;
		context.fillRect(cx + i, bottom, 1, 1);
		// Bent ribs stick out where two segments meet and at both ends.
		if (i % 8 === 0 || side === 1) {
			context.fillStyle = INK.B;
			context.fillRect(cx + i, bottom - 6 - scallop, 1, side === 1 ? 7 + scallop : 2);
		}
	}
}

/** Two frames of a leaf that tumbles through a storm. */
export const LEAVES = [
	['.OO', 'OOK', 'K..'],
	['O..', 'OO.', '.OK']
];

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
	draw: (context) => drawFrog(context, 0, 0, {}, { tick: 5 })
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
