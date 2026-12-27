import cloudsSource from './clouds.frag?raw';
import lensSource from './lens.frag?raw';
import type { Scene } from './scene.ts';

const VERTEX_SOURCE = `#version 300 es
in vec2 position;
void main() {
	gl_Position = vec4(position, 0., 1.);
}`;

const NOISE_SIZE = 256;
const MAX_PIXEL_RATIO = 1.75;
/** Resolution of the cloud pass relative to CSS pixels. Lowered on slow devices. */
const CLOUD_SCALE = { start: 0.42, min: 0.24, step: 0.06 };
/** Average seconds per frame above which the cloud pass gets coarser. */
const SLOW_FRAME = 0.04;

interface Program {
	program: WebGLProgram;
	uniform: (name: string) => WebGLUniformLocation | null;
}

/**
 * Draws the sky in two passes. The clouds are expensive and soft, so they are
 * drawn small. Rain, snow and grading are drawn on top at full resolution.
 *
 * The loop only runs while something moves and the canvas is visible.
 */
export class SkyRenderer {
	readonly #canvas: HTMLCanvasElement;
	readonly #gl: WebGL2RenderingContext;
	readonly #clouds: Program;
	readonly #lens: Program;
	readonly #noise: WebGLTexture;
	readonly #sky: WebGLTexture;
	readonly #framebuffer: WebGLFramebuffer;
	readonly #abort = new AbortController();
	readonly #resizeObserver: ResizeObserver;
	readonly #intersectionObserver: IntersectionObserver;

	#scene: Scene;
	#target: Scene;
	#dark = false;
	#paused = false;
	#visible = true;

	#time = 20;
	#lastFrame = 0;
	#frameRequest = 0;
	#averageFrame = 0;
	#cloudScale = CLOUD_SCALE.start;
	#cloudSize = [1, 1];

	#flash = 0;
	#nextFlash = 2;
	#flashAgain = false;

	/** Returns null if the browser cannot draw the sky. The CSS gradient stays visible then. */
	static create(canvas: HTMLCanvasElement, scene: Scene): SkyRenderer | null {
		const gl = canvas.getContext('webgl2', {
			antialias: false,
			alpha: false,
			powerPreference: 'low-power'
		});
		if (!gl) return null;
		try {
			return new SkyRenderer(canvas, gl, scene);
		} catch (error) {
			console.error(error);
			return null;
		}
	}

	private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, scene: Scene) {
		this.#canvas = canvas;
		this.#gl = gl;
		this.#scene = { ...scene };
		this.#target = scene;
		this.#clouds = createProgram(gl, cloudsSource);
		this.#lens = createProgram(gl, lensSource);

		// One triangle that covers the whole canvas.
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

		this.#noise = createNoise(gl);
		this.#sky = createTexture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE);
		this.#framebuffer = gl.createFramebuffer();
		this.#resize();

		this.#resizeObserver = new ResizeObserver(() => {
			this.#resize();
			this.#wake();
		});
		this.#resizeObserver.observe(canvas);
		this.#intersectionObserver = new IntersectionObserver(([entry]) => {
			this.#visible = entry.isIntersecting;
			this.#wake();
		});
		this.#intersectionObserver.observe(canvas);
		document.addEventListener('visibilitychange', () => this.#wake(), {
			signal: this.#abort.signal
		});
		this.#wake();
	}

	setScene(scene: Scene): void {
		this.#target = scene;
		this.#wake();
	}

	setDark(dark: boolean): void {
		this.#dark = dark;
		this.#wake();
	}

	setPaused(paused: boolean): void {
		this.#paused = paused;
		this.#wake();
	}

	destroy(): void {
		cancelAnimationFrame(this.#frameRequest);
		this.#abort.abort();
		this.#resizeObserver.disconnect();
		this.#intersectionObserver.disconnect();
		const gl = this.#gl;
		gl.deleteProgram(this.#clouds.program);
		gl.deleteProgram(this.#lens.program);
		gl.deleteTexture(this.#noise);
		gl.deleteTexture(this.#sky);
		gl.deleteFramebuffer(this.#framebuffer);
	}

	#wake(): void {
		if (this.#frameRequest || !this.#visible || document.hidden) return;
		this.#lastFrame = performance.now();
		this.#frameRequest = requestAnimationFrame(this.#frame);
	}

	#frame = (now: number): void => {
		this.#frameRequest = 0;
		const seconds = Math.min(0.1, Math.max(0, now - this.#lastFrame) / 1000);
		this.#lastFrame = now;

		const easing = this.#ease(seconds);
		if (this.#paused) {
			this.#flash = 0;
		} else {
			this.#time += seconds;
			this.#updateLightning(seconds);
			this.#adaptQuality(seconds);
		}
		this.#draw();

		if (this.#visible && !document.hidden && (!this.#paused || easing)) {
			this.#frameRequest = requestAnimationFrame(this.#frame);
		}
	};

	/** Moves the scene towards its target. Jumps there while paused. */
	#ease(seconds: number): boolean {
		if (this.#paused) {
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

	/** At most two flashes in a row, then at least three seconds of rest. */
	#updateLightning(seconds: number): void {
		if (this.#scene.storm < 0.05) {
			this.#flash = 0;
			return;
		}
		this.#nextFlash -= seconds;
		if (this.#scene.storm > 0.3 && this.#nextFlash < 0) {
			this.#flash = 1;
			this.#flashAgain = Math.random() < 0.5;
			this.#nextFlash = 3 + Math.random() * 5;
		}
		this.#flash *= Math.exp(-seconds * 7);
		if (this.#flashAgain && this.#flash < 0.15) {
			this.#flash = 0.6;
			this.#flashAgain = false;
		}
	}

	#adaptQuality(seconds: number): void {
		this.#averageFrame += (seconds - this.#averageFrame) * 0.05;
		if (this.#averageFrame > SLOW_FRAME && this.#cloudScale > CLOUD_SCALE.min) {
			this.#cloudScale -= CLOUD_SCALE.step;
			this.#averageFrame = SLOW_FRAME / 2;
			this.#resize();
		}
	}

	#resize(): void {
		const gl = this.#gl;
		const { width, height } = this.#canvas.getBoundingClientRect();
		const pixelRatio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
		this.#canvas.width = Math.max(1, width * pixelRatio);
		this.#canvas.height = Math.max(1, height * pixelRatio);
		this.#cloudSize = [width, height].map((side) =>
			Math.max(8, Math.round(side * this.#cloudScale))
		);
		const [cloudWidth, cloudHeight] = this.#cloudSize;
		gl.bindTexture(gl.TEXTURE_2D, this.#sky);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.RGBA8,
			cloudWidth,
			cloudHeight,
			0,
			gl.RGBA,
			gl.UNSIGNED_BYTE,
			null
		);
		gl.bindFramebuffer(gl.FRAMEBUFFER, this.#framebuffer);
		gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.#sky, 0);
	}

	#draw(): void {
		const gl = this.#gl;
		const scene = this.#scene;
		const [cloudWidth, cloudHeight] = this.#cloudSize;
		const { width, height } = this.#canvas;

		gl.bindFramebuffer(gl.FRAMEBUFFER, this.#framebuffer);
		gl.bindTexture(gl.TEXTURE_2D, this.#noise);
		this.#pass(this.#clouds, cloudWidth, cloudHeight, {
			uTime: this.#time,
			uSunHeight: scene.sunHeight,
			uSunSide: scene.sunSide,
			uClouds: scene.clouds,
			uHaze: scene.haze,
			uFlash: this.#flash,
			uWind: scene.wind
		});

		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		gl.bindTexture(gl.TEXTURE_2D, this.#sky);
		gl.generateMipmap(gl.TEXTURE_2D);
		this.#pass(this.#lens, width, height, {
			uTime: this.#time,
			uRain: scene.rain,
			uSnow: scene.snow,
			uWind: scene.wind,
			uFlash: this.#flash,
			uDark: this.#dark ? 1 : 0
		});
	}

	#pass(
		{ program, uniform }: Program,
		width: number,
		height: number,
		values: Record<string, number>
	): void {
		const gl = this.#gl;
		gl.useProgram(program);
		gl.viewport(0, 0, width, height);
		gl.uniform2f(uniform('uResolution'), width, height);
		for (const [name, value] of Object.entries(values)) gl.uniform1f(uniform(name), value);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}
}

function createProgram(gl: WebGL2RenderingContext, fragmentSource: string): Program {
	const program = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX_SOURCE],
		[gl.FRAGMENT_SHADER, fragmentSource]
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) throw new Error('Could not create shader');
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
			throw new Error(`Shader error: ${gl.getShaderInfoLog(shader)}`);
		}
	}
	gl.bindAttribLocation(program, 0, 'position');
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(`Program error: ${gl.getProgramInfoLog(program)}`);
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

function createTexture(gl: WebGL2RenderingContext, minFilter: number, wrap: number): WebGLTexture {
	const texture = gl.createTexture();
	gl.bindTexture(gl.TEXTURE_2D, texture);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
	return texture;
}

/**
 * Random values in the red channel. The green channel holds the same values
 * shifted by (37, 17), so the shader gets two depth layers from one lookup.
 */
function createNoise(gl: WebGL2RenderingContext): WebGLTexture {
	const texture = createTexture(gl, gl.LINEAR, gl.REPEAT);
	const pixels = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
	const wrap = (value: number) => value & (NOISE_SIZE - 1);
	let seed = 7; // fixed, so that the sky looks the same in every browser
	for (let i = 0; i < pixels.length; i += 4) {
		seed = (seed * 16807) % 2147483647;
		pixels[i] = (seed / 2147483647) * 255;
	}
	for (let y = 0; y < NOISE_SIZE; y++) {
		for (let x = 0; x < NOISE_SIZE; x++) {
			const source = wrap(y - 17) * NOISE_SIZE + wrap(x - 37);
			pixels[(y * NOISE_SIZE + x) * 4 + 1] = pixels[source * 4];
		}
	}
	gl.texImage2D(
		gl.TEXTURE_2D,
		0,
		gl.RGBA,
		NOISE_SIZE,
		NOISE_SIZE,
		0,
		gl.RGBA,
		gl.UNSIGNED_BYTE,
		pixels
	);
	return texture;
}
