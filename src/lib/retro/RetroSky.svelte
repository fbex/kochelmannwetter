<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { temperatureColor } from '#lib/format/temperature-color.ts';
	import { SkyRenderer } from '#lib/sky/renderer.ts';
	import type { Scene } from '#lib/sky/scene.ts';
	import { dither, interlacedRow, level, threshold } from './dither.ts';
	import type { FrogMood } from './mood.ts';
	import { drawFrog, FROG_HEIGHT, FROG_WIDTH, frogMargins, LEAVES, stamp } from './sprites.ts';

	/** The temperature curve in CSS pixels, and the frog that sits on it. */
	export interface Ground {
		line: (x: number) => number;
		temperature: (x: number) => number;
		frogX: number;
		mood: FrogMood;
	}

	/** The sky of the app in large pixels and 216 colours. Without a forecast, it has no ground. */
	let {
		scene,
		dark,
		paused,
		still,
		pixel,
		width,
		height,
		ground
	}: {
		scene: Scene;
		dark: boolean;
		paused: boolean;
		/** Reduced motion: the picture is there at once. */
		still: boolean;
		/** Width of a pixel in CSS pixels. */
		pixel: number;
		width: number;
		height: number;
		ground: Ground | null;
	} = $props();

	const FRAME_TIME = 1000 / 12;
	/** Milliseconds until the picture has arrived. */
	const LOADING_TIME = 1000;
	/** Rows until the ground has dissolved into the page. */
	const GROUND_DEPTH = 30;
	/** Height of the frog in the frames of a hop. */
	const HOP = [0, 3, 5, 3];
	/** Frames for which the frog hides its eyes after a lightning. */
	const FRIGHT = 20;

	const columns = $derived(Math.ceil(width / pixel));
	const rows = $derived(Math.ceil(height / pixel));

	const scratch = (size = 1) =>
		Object.assign(document.createElement('canvas'), { width: size, height: size }).getContext(
			'2d',
			{ willReadFrequently: true }
		)!;
	const probe = scratch();
	/** The channels of any CSS colour. */
	function channels(color: string) {
		probe.fillStyle = color;
		probe.fillRect(0, 0, 1, 1);
		return probe.getImageData(0, 0, 1, 1).data;
	}

	const surface = $derived(
		ground &&
			Array.from({ length: columns }, (_, x) => ({
				top: Math.round(ground.line(x * pixel) / pixel),
				color: channels(temperatureColor(ground.temperature(x * pixel)))
			}))
	);

	/** The latest picture of the sky. */
	let sky: ImageData | null = null;
	let loadedAt = 0;
	let tick = 5;
	/** Index in HOP. */
	let hop = 0;
	/** Frames until the frog dares to look again. */
	let fright = 0;
	let frogColumn: number | null = null;
	let visible = true;
	const copy = scratch();

	function take(canvas: HTMLCanvasElement) {
		if (copy.canvas.width !== columns) copy.canvas.width = columns;
		if (copy.canvas.height !== rows) copy.canvas.height = rows;
		copy.drawImage(canvas, 0, 0);
		sky = copy.getImageData(0, 0, columns, rows);
		dither(sky);
		loadedAt ||= performance.now();
	}

	/** For browsers that cannot draw the sky. The same colours as behind the usual one. */
	function gradient() {
		const context = scratch();
		Object.assign(context.canvas, { width: columns, height: rows });
		context.fillStyle = context.createLinearGradient(0, 0, 0, rows);
		context.fillStyle.addColorStop(0, '#1f3a63');
		context.fillStyle.addColorStop(1, '#6f8db3');
		context.fillRect(0, 0, columns, rows);
		const image = context.getImageData(0, 0, columns, rows);
		dither(image);
		return image;
	}

	const loadingProgress = () => (still ? 1 : (performance.now() - loadedAt) / LOADING_TIME);

	function drawWeather(context: CanvasRenderingContext2D) {
		const area = columns * rows;
		context.fillStyle = '#99ccff';
		for (let i = 0; i < area * 0.004 * scene.rain; i++) {
			const speed = 7 + (i % 4);
			const x = i * 61 + (i % 7) * 13 - Math.floor(tick * speed * 0.25);
			context.fillRect(modulo(x, columns), (i * 97 + tick * speed) % rows, 1, 3 + (i % 3));
		}
		context.fillStyle = '#ffffff';
		for (let i = 0; i < area * 0.006 * scene.snow; i++) {
			const x = i * 61 + (i % 7) * 13 + Math.round(3 * Math.sin(tick / 9 + i));
			const y = (i * 97 + Math.floor(tick * (0.8 + (i % 3) * 0.4))) % rows;
			const size = i % 3 === 0 ? 2 : 1;
			context.fillRect(modulo(x, columns), y, size, size);
		}
	}

	/** They fly above the ground, in the direction of the clouds. */
	function drawLeaves(context: CanvasRenderingContext2D, line: NonNullable<typeof surface>) {
		for (let i = 0; i < columns / 24; i++) {
			const x = modulo(i * 67 - tick * (5 + (i % 3)), columns);
			const y = line[x].top - 8 - ((i * 23) % 50) + Math.round(4 * Math.sin(tick / 4 + i));
			stamp(context, LEAVES[((tick >> 1) + i) % 2], x, y);
		}
	}

	const modulo = (value: number, size: number) => ((value % size) + size) % size;

	/** Below the curve, the ground dissolves into the pattern of the page. */
	function drawGround({ data }: ImageData, columnsOfGround: NonNullable<typeof surface>) {
		columnsOfGround.forEach(({ top, color }, x) => {
			for (let y = Math.max(0, top); y < rows; y++) {
				const i = (y * columns + x) * 4;
				const depth = y - top;
				if (depth === 0) data.fill(0, i, i + 3);
				else if (depth < 5 || 1 - (depth - 4) / GROUND_DEPTH > threshold(x, y)) {
					const light = depth < 3 ? 1.15 : 0.92;
					for (let channel = 0; channel < 3; channel++) {
						// Another part of the pattern, so that it does not cancel out the one above.
						data[i + channel] = level(color[channel] * light, threshold(x + 3, y + 5));
					}
				} else data[i + 3] = 0;
			}
		});
	}

	/** The picture arrives in passes, like an interlaced GIF over a modem. */
	function interlace(image: ImageData, progress: number) {
		const { data } = image;
		const original = data.slice();
		const size = columns * 4;
		for (let y = 0; y < rows; y++) {
			const row = interlacedRow(y, rows, progress);
			if (row === null) data.fill(0, y * size, (y + 1) * size);
			else data.set(original.subarray(row * size, (row + 1) * size), y * size);
		}
	}

	function paint(screen: HTMLCanvasElement) {
		const context = screen.getContext('2d', { willReadFrequently: true });
		// After a change of the size, the next picture of the sky fits again.
		if (!context || sky?.width !== columns || sky.height !== rows) return;
		context.putImageData(sky, 0, 0);
		drawWeather(context);
		const progress = loadingProgress();
		if (surface || progress < 1) {
			const image = context.getImageData(0, 0, columns, rows);
			if (surface) drawGround(image, surface);
			if (progress < 1) interlace(image, progress);
			context.putImageData(image, 0, 0);
		}
		if (surface && ground && frogColumn !== null) {
			const { mood } = ground;
			const [left, right] = frogMargins(mood);
			const x = Math.min(columns - FROG_WIDTH - right, Math.max(left, frogColumn - FROG_WIDTH / 2));
			const { top } = surface[Math.min(columns - 1, Math.max(0, frogColumn))];
			if (mood.storm) drawLeaves(context, surface);
			drawFrog(context, x, top - FROG_HEIGHT + 2, mood, {
				tick,
				hop: HOP[hop],
				// Without lightning to react to, a still picture shows the fright itself.
				startled: mood.thunder && (paused || fright > 0)
			});
		}
	}

	const source: Attachment<HTMLCanvasElement> = (canvas) => {
		const root = document.documentElement;
		// The browser continues the sky beyond the page in this colour, see app.css.
		const renderer = SkyRenderer.create(
			canvas,
			{ ...scene, rain: 0, snow: 0 },
			(color) => root.style.setProperty('--sky-edge', color),
			{ pixel, onframe: take, onstrike: () => (fright = FRIGHT) }
		);
		if (!renderer) {
			$effect(() => {
				sky = gradient();
			});
			return;
		}
		$effect(() => renderer.setPaused(paused));
		$effect(() => renderer.setDark(dark));
		// Rain and snow fall as pixels in front of the sky, not as drops on glass.
		$effect(() => renderer.setScene({ ...scene, rain: 0, snow: 0 }));
		return () => {
			renderer.destroy();
			root.style.setProperty('--sky-edge', null);
		};
	};

	const screen: Attachment<HTMLCanvasElement> = (canvas) => {
		const observer = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
		observer.observe(canvas);
		$effect(() => {
			const column = ground && Math.round(ground.frogX / pixel);
			if (column !== null && frogColumn !== null && column !== frogColumn && !still) hop ||= 1;
			frogColumn = column;
		});
		$effect(() => {
			const timer = setInterval(() => {
				if (!visible || document.hidden) return;
				if (hop > 0) hop = (hop + 1) % HOP.length;
				if (!paused) tick++;
				if (fright > 0) fright--;
				paint(canvas);
			}, FRAME_TIME);
			return () => clearInterval(timer);
		});
		return () => observer.disconnect();
	};
</script>

<!-- Both have the same size, so that every pixel of the sky fits one of the screen. -->
<canvas
	class="source"
	style:width="{columns * pixel}px"
	style:height="{rows * pixel}px"
	{@attach source}
	aria-hidden="true"
></canvas>
<canvas
	class="screen"
	width={columns}
	height={rows}
	style:width="{columns * pixel}px"
	style:height="{rows * pixel}px"
	{@attach screen}
	aria-hidden="true"
></canvas>

<style>
	canvas {
		position: absolute;
		top: 0;
		left: 0;
		z-index: -1;
	}

	/* The renderer only works on a canvas that is part of the page. */
	.source {
		opacity: 0;
	}

	.screen {
		image-rendering: pixelated;
	}
</style>
