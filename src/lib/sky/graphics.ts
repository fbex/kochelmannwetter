import accumulateSource from './accumulate.frag?raw';
import atmosphereSource from './atmosphere.frag?raw';
import cloudShapeSource from './cloud-shape.glsl?raw';
import cloudsSource from './clouds.frag?raw';
import commonSource from './common.glsl?raw';
import lensSource from './lens.frag?raw';
import lightningSource from './lightning.frag?raw';
import noiseSource from './noise.frag?raw';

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

export interface Program {
	program: WebGLProgram;
	uniform: (name: string) => WebGLUniformLocation | null;
}

/** The part that all skies have in common. Lost with the context. */
export interface Passes {
	programs: Record<PassName, Program>;
	noise: WebGLTexture;
	/** Slices of the noise that are finished. */
	noiseSlices: number;
	noiseFramebuffer: WebGLFramebuffer;
}

type Uniforms = Record<string, number | number[]>;

/**
 * A graphics context with everything that does not depend on the weather: shaders and the noise
 * for the clouds. Several skies can share one, because browsers only allow a few contexts.
 */
export class SkyGraphics {
	readonly canvas: HTMLCanvasElement;
	readonly gl: WebGL2RenderingContext;
	/** Without a graphics card, the processor draws. */
	readonly software: boolean;
	readonly wide = matchMedia('(color-gamut: p3)').matches;
	readonly #abort = new AbortController();
	#pending: PendingProgram[] = [];
	#passes: Passes | null = null;
	#lastFill = -1;

	/** Returns null if the browser cannot draw the sky. */
	static create(canvas: HTMLCanvasElement): SkyGraphics | null {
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
		return new SkyGraphics(canvas, gl);
	}

	private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
		this.canvas = canvas;
		this.gl = gl;
		this.software = isSoftware(gl);
		if (this.wide) gl.drawingBufferColorSpace = 'display-p3';
		this.#compile();
		const { signal } = this.#abort;
		// Phones take the context away when memory is short, often from a tab in the background.
		canvas.addEventListener(
			'webglcontextlost',
			(event) => {
				event.preventDefault(); // asks the browser to restore it later
				this.#passes = null;
				this.#pending = [];
			},
			{ signal }
		);
		canvas.addEventListener('webglcontextrestored', () => this.#compile(), { signal });
	}

	/** False if there is nothing to wait for: the shaders failed or the context is lost. */
	get preparing(): boolean {
		return this.#pending.length > 0 || this.#passes !== null;
	}

	destroy(): void {
		this.#abort.abort();
		const gl = this.gl;
		for (const { program } of this.#pending) gl.deleteProgram(program);
		if (!this.#passes) return;
		const { programs, noise, noiseFramebuffer } = this.#passes;
		for (const { program } of Object.values(programs)) gl.deleteProgram(program);
		gl.deleteTexture(noise);
		gl.deleteFramebuffer(noiseFramebuffer);
	}

	/** Compiling can take long on phones. It runs in the background, prepare fetches the result. */
	#compile(): void {
		this.#pending = PASS_NAMES.map((name) => startProgram(this.gl, SOURCES[name]));
	}

	/** Returns null as long as nothing can be drawn. `now` is the time of the frame. */
	prepare(now: number): Passes | null {
		if (this.#passes) return this.#fillNoise(this.#passes, now);
		const gl = this.gl;
		if (this.#pending.length === 0 || !this.#pending.every((it) => isCompiled(gl, it))) return null;
		try {
			const programs = Object.fromEntries(
				PASS_NAMES.map((name, i) => [name, finishProgram(gl, this.#pending[i])])
			) as Record<PassName, Program>;
			this.#pending = [];

			// One triangle that covers the whole canvas.
			gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
			gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
			gl.enableVertexAttribArray(0);
			gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

			this.#passes = {
				programs,
				noise: createNoise(gl),
				noiseSlices: 0,
				noiseFramebuffer: gl.createFramebuffer()
			};
			return this.#fillNoise(this.#passes, now);
		} catch (error) {
			console.error(error);
			this.#pending = [];
			return null;
		}
	}

	/** Draws the next slices of the noise. Returns null until it is complete. */
	#fillNoise(passes: Passes, now: number): Passes | null {
		if (passes.noiseSlices === NOISE_SIZE) return passes;
		// Several skies ask in the same frame, but only one batch fits into it.
		if (now === this.#lastFill) return null;
		this.#lastFill = now;
		const gl = this.gl;
		const { noise, noiseFramebuffer, programs } = passes;
		gl.bindFramebuffer(gl.FRAMEBUFFER, noiseFramebuffer);
		const end = Math.min(NOISE_SIZE, passes.noiseSlices + NOISE_BATCH);
		for (let slice = passes.noiseSlices; slice < end; slice++) {
			gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, noise, 0, slice);
			this.draw(programs.noise, [NOISE_SIZE, NOISE_SIZE], { uSize: NOISE_SIZE, uSlice: slice });
		}
		passes.noiseSlices = end;
		if (end < NOISE_SIZE) return null;
		gl.bindTexture(gl.TEXTURE_3D, noise);
		gl.generateMipmap(gl.TEXTURE_3D);
		return passes;
	}

	bindNoise({ uniform }: Program): void {
		if (!this.#passes) return;
		const gl = this.gl;
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_3D, this.#passes.noise);
		gl.uniform1i(uniform('uNoise'), 1);
		gl.activeTexture(gl.TEXTURE0);
	}

	bind({ program, uniform }: Program, textures: Record<string, WebGLTexture>): void {
		const gl = this.gl;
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
	draw(
		{ program, uniform }: Program,
		size: [number, number],
		values: Uniforms,
		resolution = size
	): void {
		const gl = this.gl;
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

/** Empty. The noise pass fills it slice by slice. */
function createNoise(gl: WebGL2RenderingContext): WebGLTexture {
	const texture = gl.createTexture();
	const levels = Math.floor(Math.log2(NOISE_SIZE)) + 1;
	gl.bindTexture(gl.TEXTURE_3D, texture);
	gl.texStorage3D(gl.TEXTURE_3D, levels, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
	gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
	return texture;
}
