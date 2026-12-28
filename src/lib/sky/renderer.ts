import accumulateSource from './accumulate.frag?raw';
import atmosphereSource from './atmosphere.frag?raw';
import cloudShapeSource from './cloud-shape.glsl?raw';
import cloudsSource from './clouds.frag?raw';
import commonSource from './common.glsl?raw';
import lensSource from './lens.frag?raw';
import lightningSource from './lightning.frag?raw';
import { Lightning, type Strike } from './lightning.ts';
import noiseSource from './noise.frag?raw';
import type { Scene } from './scene.ts';

/** Also calculates the colour of the sunlight. Once per corner instead of once per pixel. */
const VERTEX_SOURCE = `${commonSource}
in vec2 position;
uniform float uSunHeight, uSunSide;
flat out vec3 vSunOnClouds, vSunOnGround;
void main() {
	vec3 sun = sunDirection(uSunHeight, uSunSide);
	vSunOnClouds = sunlightAt(vec3(0., GROUND + 4., 0.), normalize(sun + vec3(0., .012, 0.)));
	vSunOnGround = sunlightAt(vec3(0., GROUND + 1., 0.), normalize(sun + vec3(0., .012, 0.)));
	gl_Position = vec4(position, 0., 1.);
}`;

const SOURCES = {
	noise: noiseSource,
	atmosphere: commonSource + atmosphereSource,
	clouds: commonSource + cloudShapeSource + cloudsSource,
	accumulate: commonSource + accumulateSource,
	lightning: commonSource + cloudShapeSource + lightningSource,
	lens: commonSource + lensSource
};
type PassName = keyof typeof SOURCES;
const PASS_NAMES = Object.keys(SOURCES) as PassName[];

const NOISE_SIZE = 96;
/** Slices of the noise per frame. All at once would block slow graphics cards. */
const NOISE_BATCH = 12;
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
/** Milliseconds by which a frame may come early. Displays are never exact. */
const TOLERANCE = 4;

interface Program {
	program: WebGLProgram;
	uniform: (name: string) => WebGLUniformLocation | null;
}

interface Target {
	texture: WebGLTexture;
	framebuffer: WebGLFramebuffer;
	width: number;
	height: number;
}

/** Everything that lives on the graphics card and is lost with the context. */
interface Resources {
	passes: Record<PassName, Program>;
	noise: WebGLTexture;
	/** Slices of the noise that are finished. */
	noiseSlices: number;
	noiseFramebuffer: WebGLFramebuffer;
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
 */
export class SkyRenderer {
	readonly #canvas: HTMLCanvasElement;
	readonly #gl: WebGL2RenderingContext;
	readonly #onedge: (color: string | null) => void;
	readonly #abort = new AbortController();
	readonly #resizeObserver: ResizeObserver;
	readonly #intersectionObserver: IntersectionObserver;

	/** Null until the shaders are compiled and after the browser has taken the context away. */
	#resources: Resources | null = null;
	#pending: PendingProgram[] = [];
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

	readonly #wide = matchMedia('(color-gamut: p3)').matches;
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
		onedge: (color: string | null) => void
	): SkyRenderer | null {
		const gl = canvas.getContext('webgl2', {
			antialias: false,
			alpha: false,
			powerPreference: 'low-power'
		});
		// Brightness beyond white has to survive until the last pass.
		if (
			!gl?.getExtension('EXT_color_buffer_float') &&
			!gl?.getExtension('EXT_color_buffer_half_float')
		)
			return null;
		return new SkyRenderer(canvas, gl, scene, onedge);
	}

	private constructor(
		canvas: HTMLCanvasElement,
		gl: WebGL2RenderingContext,
		scene: Scene,
		onedge: (color: string | null) => void
	) {
		this.#canvas = canvas;
		this.#gl = gl;
		this.#scene = { ...scene };
		this.#target = scene;
		this.#onedge = onedge;
		this.#tooSlow = isSoftware(gl);
		if (this.#tooSlow) this.#level = QUALITY.length - 1;
		if (this.#wide) gl.drawingBufferColorSpace = 'display-p3';
		this.#compile();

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
		// Phones take the context away when memory is short, often from a tab in the background.
		canvas.addEventListener(
			'webglcontextlost',
			(event) => {
				event.preventDefault(); // asks the browser to restore it later
				this.#resources = null;
				this.#pending = [];
				this.#drawn = false;
				this.#edge = null;
				this.#onedge(null);
			},
			{ signal }
		);
		canvas.addEventListener(
			'webglcontextrestored',
			() => {
				this.#compile();
				this.#wake();
			},
			{ signal }
		);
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
		const gl = this.#gl;
		for (const { program } of this.#pending) gl.deleteProgram(program);
		if (!this.#resources) return;
		const { passes, noise, noiseFramebuffer, atmosphere, samples, history, lightning } =
			this.#resources;
		for (const { program } of Object.values(passes)) gl.deleteProgram(program);
		gl.deleteTexture(noise);
		gl.deleteFramebuffer(noiseFramebuffer);
		for (const { texture, framebuffer } of [atmosphere, samples, ...history, lightning]) {
			gl.deleteTexture(texture);
			gl.deleteFramebuffer(framebuffer);
		}
	}

	/** Compiling can take long on phones. It runs in the background, #prepare fetches the result. */
	#compile(): void {
		this.#pending = PASS_NAMES.map((name) => startProgram(this.#gl, SOURCES[name]));
	}

	/** Returns null as long as nothing can be drawn. */
	#prepare(): Resources | null {
		if (this.#resources) return this.#fillNoise(this.#resources);
		const gl = this.#gl;
		if (this.#pending.length === 0 || !this.#pending.every((it) => isCompiled(gl, it))) return null;
		try {
			const passes = Object.fromEntries(
				PASS_NAMES.map((name, i) => [name, finishProgram(gl, this.#pending[i])])
			) as Record<PassName, Program>;
			this.#pending = [];

			// One triangle that covers the whole canvas.
			gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
			gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
			gl.enableVertexAttribArray(0);
			gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

			this.#resources = {
				passes,
				noise: createNoise(gl),
				noiseSlices: 0,
				noiseFramebuffer: gl.createFramebuffer(),
				atmosphere: createTarget(gl),
				samples: createTarget(gl),
				history: [createTarget(gl), createTarget(gl)],
				lightning: createTarget(gl)
			};
			this.#resize();
			return this.#fillNoise(this.#resources);
		} catch (error) {
			console.error(error);
			this.#pending = [];
			return null;
		}
	}

	/** Draws the next slices of the noise. Returns null until it is complete. */
	#fillNoise(resources: Resources): Resources | null {
		if (resources.noiseSlices === NOISE_SIZE) return resources;
		const gl = this.#gl;
		const { noise, noiseFramebuffer, passes } = resources;
		gl.bindFramebuffer(gl.FRAMEBUFFER, noiseFramebuffer);
		const end = Math.min(NOISE_SIZE, resources.noiseSlices + NOISE_BATCH);
		for (let slice = resources.noiseSlices; slice < end; slice++) {
			gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, noise, 0, slice);
			this.#pass(passes.noise, [NOISE_SIZE, NOISE_SIZE], { uSize: NOISE_SIZE, uSlice: slice });
		}
		resources.noiseSlices = end;
		if (end < NOISE_SIZE) return null;
		gl.bindTexture(gl.TEXTURE_3D, noise);
		gl.generateMipmap(gl.TEXTURE_3D);
		return resources;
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
		const resources = this.#prepare();
		if (!resources) {
			if (this.#pending.length > 0 || this.#resources) this.#wake();
			return;
		}

		const falling = this.#scene.rain > 0.02 || this.#scene.snow > 0.02;
		const interval = falling || this.#moving ? FAST_INTERVAL : CLOUD_INTERVAL;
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
			const strike = this.#lightning.update(step, this.#scene.storm);
			if (strike) this.#drawLightning(resources, strike);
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
		const area = Math.max(1, width * height);
		const quality = QUALITY[this.#paused && !this.#tooSlow ? 0 : this.#level];
		const ratio = Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / area)) * quality.display;
		this.#canvas.width = Math.max(1, Math.round(width * ratio));
		this.#canvas.height = Math.max(1, Math.round(height * ratio));

		const cloudRatio =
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
		const sun = `${sunHeight.toFixed(4)} ${sunSide.toFixed(4)}`;
		if (sun === this.#drawnSun) return;
		this.#drawnSun = sun;
		this.#gl.bindFramebuffer(this.#gl.FRAMEBUFFER, atmosphere.framebuffer);
		this.#pass(passes.atmosphere, [atmosphere.width, atmosphere.height], {
			uSunHeight: sunHeight,
			uSunSide: sunSide
		});
	}

	#drawClouds(resources: Resources): void {
		this.#drawAtmosphere(resources);
		const gl = this.#gl;
		const scene = this.#scene;
		const { passes, atmosphere, noise, samples, history } = resources;
		const [previous, next] = history;
		const jitter = JITTER[this.#frameCount % JITTER.length];
		// Shifts the steps through the clouds, which would be visible otherwise. The pixels of a block
		// share the shifts evenly, so that no pattern remains between the blocks.
		const round = Math.floor(this.#frameCount / JITTER.length);
		const offset = (this.#frameCount / JITTER.length + round * 0.618) % 1;
		this.#drift += this.#driftStep;

		gl.bindFramebuffer(gl.FRAMEBUFFER, samples.framebuffer);
		this.#bind(passes.clouds, { uAtmosphere: atmosphere.texture });
		this.#bindNoise(passes.clouds, noise);
		this.#pass(
			passes.clouds,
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
		this.#bind(passes.accumulate, { uCurrent: samples.texture, uHistory: previous.texture });
		this.#pass(passes.accumulate, [next.width, next.height], {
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

	#drawLightning({ passes, noise, lightning }: Resources, { from, via, to }: Strike): void {
		const gl = this.#gl;
		const scene = this.#scene;
		gl.bindFramebuffer(gl.FRAMEBUFFER, lightning.framebuffer);
		this.#bind(passes.lightning, {});
		this.#bindNoise(passes.lightning, noise);
		this.#pass(passes.lightning, [lightning.width, lightning.height], {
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
		this.#bind(passes.lens, {
			uAtmosphere: atmosphere.texture,
			uClouds: history[0].texture,
			uLightning: lightning.texture
		});
		this.#pass(passes.lens, [width, height], {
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
			uWide: this.#wide ? 1 : 0
		});
	}

	#bindNoise({ uniform }: Program, noise: WebGLTexture): void {
		const gl = this.#gl;
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_3D, noise);
		gl.uniform1i(uniform('uNoise'), 1);
		gl.activeTexture(gl.TEXTURE0);
	}

	#bind({ program, uniform }: Program, textures: Record<string, WebGLTexture>): void {
		const gl = this.#gl;
		gl.useProgram(program);
		Object.entries(textures).forEach(([name, texture], i) => {
			const unit = i === 0 ? 0 : i + 1; // unit 1 belongs to the 3D noise
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, texture);
			gl.uniform1i(uniform(name), unit);
		});
		gl.activeTexture(gl.TEXTURE0);
	}

	/** Draws into the bound framebuffer. `resolution` differs from `size` for partial images. */
	#pass(
		{ program, uniform }: Program,
		size: [number, number],
		values: Record<string, number | number[]>,
		resolution = size
	): void {
		const gl = this.#gl;
		gl.useProgram(program);
		gl.viewport(0, 0, ...size);
		gl.uniform2f(uniform('uResolution'), ...resolution);
		for (const [name, value] of Object.entries(values)) {
			if (typeof value === 'number') gl.uniform1f(uniform(name), value);
			else gl.uniform2fv(uniform(name), value);
		}
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}
}

/** Without a graphics card, the processor draws the sky and nothing is left for the page. */
function isSoftware(gl: WebGL2RenderingContext): boolean {
	const info = gl.getExtension('WEBGL_debug_renderer_info');
	const name = info && String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
	return /swiftshader|llvmpipe|basic render/i.test(name ?? '');
}

interface PendingProgram {
	program: WebGLProgram;
	shaders: WebGLShader[];
}

/** Starts compiling without asking for the result, because asking would block the page. */
function startProgram(gl: WebGL2RenderingContext, fragmentSource: string): PendingProgram {
	const program = gl.createProgram();
	const shaders = (
		[
			[gl.VERTEX_SHADER, VERTEX_SOURCE],
			[gl.FRAGMENT_SHADER, fragmentSource]
		] as const
	).flatMap(([type, source]) => {
		const shader = gl.createShader(type);
		if (!shader) return []; // only while the context is lost
		gl.shaderSource(shader, `#version 300 es\n${source}`);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
		return [shader];
	});
	gl.bindAttribLocation(program, 0, 'position');
	gl.linkProgram(program);
	return { program, shaders };
}

/** Browsers without this extension wait in finishProgram instead. */
function isCompiled(gl: WebGL2RenderingContext, { program }: PendingProgram): boolean {
	const parallel = gl.getExtension('KHR_parallel_shader_compile');
	return !parallel || gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) === true;
}

function finishProgram(gl: WebGL2RenderingContext, { program, shaders }: PendingProgram): Program {
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		const logs = [gl.getProgramInfoLog(program), ...shaders.map((it) => gl.getShaderInfoLog(it))];
		throw new Error(`Program error: ${logs.filter(Boolean).join(' ')}`);
	}

	const locations = new Map<string, WebGLUniformLocation | null>();
	return {
		program,
		uniform(name) {
			if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
			return locations.get(name) ?? null;
		}
	};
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

/** Empty. The noise pass fills it slice by slice. */
function createNoise(gl: WebGL2RenderingContext): WebGLTexture {
	const texture = gl.createTexture();
	const levels = Math.floor(Math.log2(NOISE_SIZE)) + 1;
	gl.bindTexture(gl.TEXTURE_3D, texture);
	gl.texStorage3D(gl.TEXTURE_3D, levels, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
	gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
	return texture;
}
