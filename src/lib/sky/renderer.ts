import { SkyGraphics, type Passes, type Program } from './graphics.ts';
import { Lightning, type Strike } from './lightning.ts';
import type { Scene } from './scene.ts';

const ATMOSPHERE_WIDTH = 192;
/** Enough for a 5K display at its full resolution. */
const MAX_PIXELS = 15_000_000;
/** The clouds are soft. From this size on, more pixels make no visible difference. */
const MAX_CLOUD_PIXELS = 7_000_000;
/**
 * Resolution of the display and of the clouds, relative to the best one. Slow devices move down
 * step by step. The clouds go first, because they cost the most and lose the least.
 */
const QUALITY = [
	{ display: 1, clouds: 1 },
	{ display: 1, clouds: 0.75 },
	{ display: 1, clouds: 0.55 },
	{ display: 0.75, clouds: 0.4 },
	{ display: 0.5, clouds: 0.3 }
];
/** Median seconds per frame above which the sky gets coarser. */
const SLOW_FRAME = 0.045;
/** The same for going to the lowest quality at once, for example without a graphics card. */
const VERY_SLOW_FRAME = 0.15;
/** Frames that are measured before the quality changes. */
const MEASURED_FRAMES = 24;
/** Each frame draws one of these pixels in every block. The same size as BLOCK in common.glsl. */
const BLOCK = 3;
const JITTER = [
	[1, 1],
	[0, 0],
	[2, 2],
	[2, 0],
	[0, 2],
	[1, 0],
	[1, 2],
	[0, 1],
	[2, 1]
];
/** Frames until the clouds are free of noise. Drawn even while the sky is paused. */
const SETTLE_FRAMES = 5 * JITTER.length;
/** The same for devices that are too slow for motion. A little noise is better than a long wait. */
const SLOW_SETTLE_FRAMES = JITTER.length;
/** Share of a new sample in the clouds. Less noise, but slower changes, the smaller it is. */
const MIN_BLEND = 0.2;
/** Share of a new image while the weather changes. Smaller is smoother, but lags behind. */
const MOVING_BLEND = 0.35;
/** Speed of the clouds in a light breeze, in heights of the cloud base per second. */
const DRIFT_SPEED = 0.022;
/** Clouds drift slowly, so a lower rate looks the same and saves most of the work. */
const CLOUD_INTERVAL = 1000 / 30;
/** Rain and snow fall fast. Displays with more than 60 Hz would only cost battery. */
const FAST_INTERVAL = 1000 / 60;
/** Reading pixels makes the processor wait for the graphics card, so it happens rarely. */
const EDGE_INTERVAL = 1000;
/** The same while the weather changes. */
const MOVING_EDGE_INTERVAL = 100;
/** Smaller changes of the edge, from 0 to 255, are not worth painting the page again. */
const EDGE_TOLERANCE = 2;
/** Large pixels look right when they move in steps. */
const COARSE_INTERVAL = 1000 / 12;
/** Milliseconds by which a frame may come early. Displays are never exact. */
const TOLERANCE = 4;

/** Height in the sky at which the camera looks. */
const PITCH = 0.36;
/** Half of the height that the camera sees, relative to the size of the picture. */
const HALF_VIEW = 0.485;
/** Height of the moon, see lens.frag. */
const MOON_HEIGHT = 0.62;

/** Draws all strips, one after the other. Undefined until the first strip needs it. */
let stripGraphics: SkyGraphics | null | undefined;

/**
 * Draws a few large pixels, for looks that work on the picture before it is shown. The renderer
 * calls `onframe` right after drawing, because the browser clears the canvas afterwards.
 */
export interface Coarse {
	/** Width of a pixel in CSS pixels. */
	pixel: number;
	onframe: (canvas: HTMLCanvasElement) => void;
	/** Called in the moment lightning strikes. */
	onstrike?: () => void;
}

interface Target {
	texture: WebGLTexture;
	framebuffer: WebGLFramebuffer;
	width: number;
	height: number;
}

/** Everything that lives on the graphics card and is lost with the context. */
interface Resources {
	passes: Passes;
	atmosphere: Target;
	/** The clouds of the current frame at a third of the resolution. */
	samples: Target;
	/** Sharp clouds, collected over several frames. The first one is the latest. */
	history: [Target, Target];
	/** Light of the latest lightning inside the clouds. */
	lightning: Target;
}

/**
 * Draws the sky in several passes: light in clear air, clouds, and everything that needs
 * the full resolution of the display on top.
 *
 * The clouds are the expensive part. Each frame draws only a ninth of their pixels, and the
 * accumulate pass moves the earlier ones along with the wind.
 *
 * The loop only runs while something moves and the canvas is visible.
 *
 * A strip is a flat window into the sky. All strips share one graphics context, and each copies
 * its picture into its own canvas.
 */
export class SkyRenderer {
	readonly #canvas: HTMLCanvasElement;
	readonly #graphics: SkyGraphics;
	readonly #gl: WebGL2RenderingContext;
	/** Where a strip copies its picture. Null for the sky that draws into its canvas directly. */
	readonly #copy: CanvasRenderingContext2D | null;
	/** Gives each strip other clouds and stars. */
	readonly #seed: number;
	readonly #onedge: ((color: string | null) => void) | undefined;
	readonly #coarse: Coarse | undefined;
	readonly #abort = new AbortController();
	readonly #resizeObserver: ResizeObserver;
	readonly #intersectionObserver: IntersectionObserver;

	/** Null until the shaders are compiled and after the browser has taken the context away. */
	#resources: Resources | null = null;
	/** Whether the canvas shows a sky. */
	#drawn = false;
	/** Whether the scene still moves towards its target. */
	#moving = false;
	#scene: Scene;
	#target: Scene;
	#dark = false;
	#paused = false;
	/** The device is too slow for motion. It gets a still image that follows the weather. */
	#tooSlow: boolean;
	#visible = true;

	#time = 20;
	#lastFrame = 0;
	#lastClouds = 0;
	#frameRequest = 0;
	/** Durations of the latest frames in seconds. */
	#durations: number[] = [];
	/** Index in QUALITY. */
	#level = 0;
	/** Counts the drawn cloud frames. */
	#frameCount = 0;
	/** Cloud frames since the history became useless. */
	#settled = 0;
	/** Distance the clouds have travelled, and how much of it since the last cloud frame. */
	#drift = 0;
	#driftStep = 0;
	/** Position of the sun for which the atmosphere is drawn. */
	#drawnSun = '';

	/** Average colour of the upper edge, and when it was read. */
	#edge: number[] | null = null;
	#lastEdge = 0;

	readonly #lightning = new Lightning();

	/**
	 * Returns null if the browser cannot draw the sky.
	 * `onedge` gets the CSS colour of the sky at its upper edge whenever it changes, or null when
	 * the canvas shows no sky. The CSS gradient should be visible then.
	 */
	static create(
		canvas: HTMLCanvasElement,
		scene: Scene,
		onedge: (color: string | null) => void,
		coarse?: Coarse
	): SkyRenderer | null {
		const graphics = SkyGraphics.create(canvas);
		return graphics && new SkyRenderer(canvas, graphics, scene, null, 0, onedge, coarse);
	}

	/** `index` counts the strips, so that no two look the same. */
	static createStrip(
		canvas: HTMLCanvasElement,
		scene: Scene,
		index: number,
		onedge?: (color: string | null) => void,
		coarse?: Coarse
	): SkyRenderer | null {
		stripGraphics ??= SkyGraphics.create(document.createElement('canvas'));
		const copy = canvas.getContext('2d', {
			colorSpace: stripGraphics?.wide ? 'display-p3' : 'srgb',
			willReadFrequently: !!coarse
		});
		return (
			stripGraphics &&
			copy &&
			new SkyRenderer(canvas, stripGraphics, scene, copy, index, onedge, coarse)
		);
	}

	private constructor(
		canvas: HTMLCanvasElement,
		graphics: SkyGraphics,
		scene: Scene,
		copy: CanvasRenderingContext2D | null,
		seed: number,
		onedge?: (color: string | null) => void,
		coarse?: Coarse
	) {
		this.#canvas = canvas;
		this.#graphics = graphics;
		this.#gl = graphics.gl;
		this.#copy = copy;
		this.#seed = seed;
		this.#drift = seed * 5.3;
		this.#scene = { ...scene };
		this.#target = scene;
		this.#onedge = onedge;
		this.#coarse = coarse;
		this.#tooSlow = graphics.software;
		if (this.#tooSlow) this.#level = QUALITY.length - 1;

		this.#resizeObserver = new ResizeObserver(() => {
			const resources = this.#resources;
			if (!resources) return;
			this.#resize();
			// A resize clears the canvas, so it is drawn again before the browser shows it.
			if (this.#drawn) {
				this.#drawClouds(resources);
				this.#drawLens(resources);
			}
			this.#wake();
		});
		this.#resizeObserver.observe(canvas);
		this.#intersectionObserver = new IntersectionObserver(([entry]) => {
			this.#visible = entry.isIntersecting;
			this.#wake();
		});
		this.#intersectionObserver.observe(canvas);
		const { signal } = this.#abort;
		document.addEventListener('visibilitychange', () => this.#wake(), { signal });
		// SkyGraphics listens first and restores its part.
		graphics.canvas.addEventListener(
			'webglcontextlost',
			() => {
				this.#resources = null;
				this.#drawn = false;
				this.#edge = null;
				this.#onedge?.(null);
			},
			{ signal }
		);
		graphics.canvas.addEventListener('webglcontextrestored', () => this.#wake(), { signal });
		this.#wake();
	}

	setScene(scene: Scene): void {
		this.#target = scene;
		// A still image jumps to the new weather, a moving one eases towards it.
		if (this.#still) this.#settled = 0;
		this.#wake();
	}

	setDark(dark: boolean): void {
		this.#dark = dark;
		this.#wake();
	}

	setPaused(paused: boolean): void {
		this.#paused = paused;
		// A paused sky has time for its best quality.
		if (this.#level > 0 && !this.#tooSlow) this.#resize();
		this.#wake();
	}

	destroy(): void {
		cancelAnimationFrame(this.#frameRequest);
		this.#abort.abort();
		this.#resizeObserver.disconnect();
		this.#intersectionObserver.disconnect();
		if (this.#resources) {
			const { atmosphere, samples, history, lightning } = this.#resources;
			for (const { texture, framebuffer } of [atmosphere, samples, ...history, lightning]) {
				this.#gl.deleteTexture(texture);
				this.#gl.deleteFramebuffer(framebuffer);
			}
		}
		// The next strips need the shared graphics again.
		if (!this.#copy) this.#graphics.destroy();
	}

	/** Returns null as long as nothing can be drawn. */
	#prepare(now: number): Resources | null {
		const passes = this.#graphics.prepare(now);
		if (!passes || this.#resources) return this.#resources;
		const gl = this.#gl;
		this.#resources = {
			passes,
			atmosphere: createTarget(gl),
			samples: createTarget(gl),
			history: [createTarget(gl), createTarget(gl)],
			lightning: createTarget(gl)
		};
		this.#resize();
		return this.#resources;
	}

	get #still(): boolean {
		return this.#paused || this.#tooSlow;
	}

	#wake(): void {
		if (this.#frameRequest || !this.#visible || document.hidden) return;
		this.#lastFrame = performance.now();
		this.#frameRequest = requestAnimationFrame(this.#frame);
	}

	#frame = (now: number): void => {
		this.#frameRequest = 0;
		const still = this.#still;
		const resources = this.#prepare(now);
		if (!resources) {
			if (this.#graphics.preparing) this.#wake();
			return;
		}

		const falling = this.#scene.rain > 0.02 || this.#scene.snow > 0.02;
		const interval = this.#coarse
			? COARSE_INTERVAL
			: falling || this.#moving
				? FAST_INTERVAL
				: CLOUD_INTERVAL;
		if (!still && this.#drawn && now - this.#lastFrame < interval - TOLERANCE) {
			this.#frameRequest = requestAnimationFrame(this.#frame);
			return;
		}

		const seconds = Math.max(0, now - this.#lastFrame) / 1000;
		const step = Math.min(0.1, seconds);
		this.#lastFrame = now;

		this.#moving = this.#ease(step);
		if (still) {
			this.#lightning.stop();
		} else {
			this.#time += step;
			this.#driftStep += step * DRIFT_SPEED * this.#scene.wind;
			// Strips stay calm. Several thunderstorms at once would flash too often for sensitive people.
			const strike = this.#copy ? null : this.#lightning.update(step, this.#scene.storm);
			if (strike) {
				this.#drawLightning(resources, strike);
				this.#coarse?.onstrike?.();
			}
			this.#adaptQuality(seconds);
		}
		if (still || this.#moving || now - this.#lastClouds >= CLOUD_INTERVAL - TOLERANCE) {
			this.#drawClouds(resources);
			this.#lastClouds = now;
		}
		this.#drawLens(resources);
		this.#drawn = true;

		const settling = this.#settled < (this.#tooSlow ? SLOW_SETTLE_FRAMES : SETTLE_FRAMES);
		const goesOn = this.#visible && !document.hidden && (!still || settling);
		const edgeInterval = this.#moving ? MOVING_EDGE_INTERVAL : EDGE_INTERVAL;
		if (!this.#edge || !goesOn || now - this.#lastEdge >= edgeInterval) {
			this.#readEdge();
			this.#lastEdge = now;
		}
		if (goesOn) this.#frameRequest = requestAnimationFrame(this.#frame);
	};

	/** Has to run right after drawing, because the browser clears the canvas afterwards. */
	#readEdge(): void {
		if (!this.#onedge) return;
		// Lightning is over before the next look.
		if (this.#edge && Math.max(...this.#lightning.flash) > 0.01) return;
		const gl = this.#gl;
		const { width, height } = this.#canvas;
		const pixels = new Uint8Array(width * 4);
		gl.readPixels(0, height - 1, width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
		const edge = [0, 0, 0];
		pixels.forEach((value, i) => {
			if (i % 4 < 3) edge[i % 4] += value / width;
		});
		const previous = this.#edge;
		if (previous && edge.every((value, i) => Math.abs(value - previous[i]) < EDGE_TOLERANCE))
			return;
		this.#edge = edge;
		const channels = edge.map((value) => (value / 255).toFixed(4)).join(' ');
		this.#onedge(`color(${gl.drawingBufferColorSpace ?? 'srgb'} ${channels})`);
	}

	/** Moves the scene towards its target. Jumps there while paused. */
	#ease(seconds: number): boolean {
		if (this.#still) {
			this.#scene = { ...this.#target };
			return false;
		}
		let moving = false;
		for (const key of Object.keys(this.#target) as (keyof Scene)[]) {
			const distance = this.#target[key] - this.#scene[key];
			if (Math.abs(distance) > 0.002) {
				this.#scene[key] += distance * (1 - Math.exp(-seconds * 6));
				moving = true;
			} else {
				this.#scene[key] = this.#target[key];
			}
		}
		return moving;
	}

	/**
	 * The median ignores single long frames. They happen on fast devices as well, for example while
	 * the page loads or the driver prepares the shaders.
	 */
	#adaptQuality(seconds: number): void {
		if (this.#coarse) return;
		this.#durations.push(seconds);
		if (this.#durations.length < MEASURED_FRAMES) return;
		const median = this.#durations.sort((a, b) => a - b)[MEASURED_FRAMES / 2];
		this.#durations = [];
		if (median <= SLOW_FRAME) return;
		const lowest = QUALITY.length - 1;
		if (this.#level === lowest) {
			this.#tooSlow = true;
			return;
		}
		this.#level = median > VERY_SLOW_FRAME ? lowest : this.#level + 1;
		this.#resize();
	}

	#resize(): void {
		if (!this.#resources) return;
		const { atmosphere, samples, history, lightning } = this.#resources;
		const gl = this.#gl;
		const { width, height } = this.#canvas.getBoundingClientRect();
		// Strips share the screen, so each only gets its part of the pixels.
		const area = Math.max(1, width * height, this.#copy ? innerWidth * innerHeight : 0);
		const quality = QUALITY[this.#paused && !this.#tooSlow ? 0 : this.#level];
		// Large pixels are few, so the quality never has to go down.
		const coarseRatio = this.#coarse && 1 / this.#coarse.pixel;
		const ratio =
			coarseRatio ?? Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / area)) * quality.display;
		// Large pixels at the edges may be cut off, but none may be missing.
		const round = this.#coarse ? Math.ceil : Math.round;
		this.#canvas.width = Math.max(1, round(width * ratio));
		this.#canvas.height = Math.max(1, round(height * ratio));
		if (this.#copy) {
			const shared = this.#graphics.canvas;
			if (shared.width < this.#canvas.width) shared.width = this.#canvas.width;
			if (shared.height < this.#canvas.height) shared.height = this.#canvas.height;
		}

		const cloudRatio =
			coarseRatio ??
			Math.min(devicePixelRatio, Math.sqrt(MAX_CLOUD_PIXELS / area)) * quality.clouds;
		const [columns, rows] = [width, height].map((side) =>
			Math.max(4, Math.ceil((side * cloudRatio) / BLOCK))
		);
		resizeTarget(gl, samples, columns, rows);
		for (const target of history) resizeTarget(gl, target, columns * BLOCK, rows * BLOCK);
		// Light inside a cloud has soft edges, half the resolution is enough.
		resizeTarget(gl, lightning, (columns * BLOCK) >> 1, (rows * BLOCK) >> 1);
		const atmosphereHeight = Math.max(8, Math.round((ATMOSPHERE_WIDTH * height) / (width || 1)));
		resizeTarget(gl, atmosphere, ATMOSPHERE_WIDTH, atmosphereHeight);
		// The new textures are empty.
		this.#lastClouds = 0;
		this.#settled = 0;
		this.#drawnSun = '';
	}

	#drawAtmosphere({ passes, atmosphere }: Resources): void {
		const { sunHeight, sunSide } = this.#scene;
		const sun = `${this.#pitch.toFixed(4)} ${sunHeight.toFixed(4)} ${sunSide.toFixed(4)}`;
		if (sun === this.#drawnSun) return;
		this.#drawnSun = sun;
		this.#gl.bindFramebuffer(this.#gl.FRAMEBUFFER, atmosphere.framebuffer);
		this.#pass(passes.programs.atmosphere, [atmosphere.width, atmosphere.height], {
			uSunHeight: sunHeight,
			uSunSide: sunSide
		});
	}

	#drawClouds(resources: Resources): void {
		this.#drawAtmosphere(resources);
		const gl = this.#gl;
		const scene = this.#scene;
		const { passes, atmosphere, samples, history } = resources;
		const { clouds, accumulate } = passes.programs;
		const [previous, next] = history;
		const jitter = JITTER[this.#frameCount % JITTER.length];
		// Shifts the steps through the clouds, which would be visible otherwise. The pixels of a block
		// share the shifts evenly, so that no pattern remains between the blocks.
		const round = Math.floor(this.#frameCount / JITTER.length);
		const offset = (this.#frameCount / JITTER.length + round * 0.618) % 1;
		this.#drift += this.#driftStep;

		gl.bindFramebuffer(gl.FRAMEBUFFER, samples.framebuffer);
		this.#graphics.bind(clouds, { uAtmosphere: atmosphere.texture });
		this.#graphics.bindNoise(clouds);
		this.#pass(
			clouds,
			[samples.width, samples.height],
			{
				uJitter: jitter,
				uTime: this.#time,
				uOffset: offset,
				uDrift: this.#drift,
				uSunHeight: scene.sunHeight,
				uSunSide: scene.sunSide,
				uClouds: scene.clouds,
				uHaze: scene.haze,
				uStorm: scene.storm
			},
			[next.width, next.height]
		);

		gl.bindFramebuffer(gl.FRAMEBUFFER, next.framebuffer);
		this.#graphics.bind(accumulate, { uCurrent: samples.texture, uHistory: previous.texture });
		this.#pass(accumulate, [next.width, next.height], {
			uJitter: jitter,
			uDriftStep: this.#driftStep,
			uBlend: Math.max(MIN_BLEND, 1 / (2 + Math.floor(this.#settled / JITTER.length))),
			uSoft: this.#settled === 0 ? 1 : this.#moving ? MOVING_BLEND : 0
		});
		if (scene.rain > 0.02) {
			// Blurred copies for the view through wet glass.
			gl.bindTexture(gl.TEXTURE_2D, next.texture);
			gl.generateMipmap(gl.TEXTURE_2D);
		}

		resources.history = [next, previous];
		this.#driftStep = 0;
		this.#frameCount++;
		this.#settled = this.#moving ? 1 : this.#settled + 1;
	}

	#drawLightning({ passes, lightning }: Resources, { from, via, to }: Strike): void {
		const gl = this.#gl;
		const scene = this.#scene;
		const program = passes.programs.lightning;
		gl.bindFramebuffer(gl.FRAMEBUFFER, lightning.framebuffer);
		this.#graphics.bind(program, {});
		this.#graphics.bindNoise(program);
		this.#pass(program, [lightning.width, lightning.height], {
			uTime: this.#time,
			uDrift: this.#drift,
			uClouds: scene.clouds,
			uStorm: scene.storm,
			uHaze: scene.haze,
			uFrom: from,
			uVia: via,
			uTo: to
		});
		// Blurred copies for the view through wet glass.
		gl.bindTexture(gl.TEXTURE_2D, lightning.texture);
		gl.generateMipmap(gl.TEXTURE_2D);
	}

	#drawLens({ passes, atmosphere, history, lightning }: Resources): void {
		const gl = this.#gl;
		const scene = this.#scene;
		const { width, height } = this.#canvas;

		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		this.#graphics.bind(passes.programs.lens, {
			uAtmosphere: atmosphere.texture,
			uClouds: history[0].texture,
			uLightning: lightning.texture
		});
		this.#pass(passes.programs.lens, [width, height], {
			uTime: this.#time,
			uSunHeight: scene.sunHeight,
			uSunSide: scene.sunSide,
			uMoon: scene.moon,
			uRain: scene.rain,
			uSnow: scene.snow,
			uWind: scene.wind,
			uStorm: scene.storm,
			uFlash: this.#lightning.flash,
			uDark: this.#dark ? 1 : 0,
			uWide: this.#graphics.wide ? 1 : 0
		});
		// Has to happen right after drawing, because the browser clears the shared canvas afterwards.
		this.#copy?.drawImage(
			gl.canvas,
			0,
			gl.canvas.height - height,
			width,
			height,
			0,
			0,
			width,
			height
		);
		this.#coarse?.onframe(this.#canvas);
	}

	/**
	 * Height at which the camera looks. A strip only shows a part of the view and follows the sun
	 * and the moon in it. Without a strip, everything is in view.
	 */
	get #pitch(): number {
		if (!this.#copy) return PITCH;
		const { width, height } = this.#canvas;
		const half = (HALF_VIEW * height) / Math.max(Math.min(height, width * 1.5), width / 3);
		const sun = this.#scene.sunHeight * 0.9 + 0.02; // as in common.glsl
		const night = Math.min(1, Math.max(0, (0.02 - sun) / 0.17));
		const aim = Math.max(sun, 0.05) * (1 - night) + MOON_HEIGHT * night;
		const room = Math.max(0, HALF_VIEW - half);
		return PITCH + Math.min(room, Math.max(-room, aim - PITCH));
	}

	/** Adds what all passes need to know about the camera. */
	#pass(
		program: Program,
		size: [number, number],
		values: Record<string, number | number[]>,
		resolution = size
	): void {
		const view = { uPitch: this.#pitch, uStrip: this.#copy ? 1 : 0, uSeed: this.#seed };
		this.#graphics.draw(program, size, { ...values, ...view }, resolution);
	}
}

function createTarget(gl: WebGL2RenderingContext): Target {
	const texture = gl.createTexture();
	gl.bindTexture(gl.TEXTURE_2D, texture);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	return { texture, framebuffer: gl.createFramebuffer(), width: 1, height: 1 };
}

function resizeTarget(
	gl: WebGL2RenderingContext,
	target: Target,
	width: number,
	height: number
): void {
	target.width = width;
	target.height = height;
	gl.bindTexture(gl.TEXTURE_2D, target.texture);
	gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
	gl.generateMipmap(gl.TEXTURE_2D); // a texture without all levels reads as black
	gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
	gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
}
