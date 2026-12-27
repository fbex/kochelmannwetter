import { MercatorCoordinate, type CustomLayerInterface, type Map } from 'maplibre-gl';
import { blendAt } from '../weather/radar.ts';
import type { Radar } from '../weather/types.ts';
import fragmentSource from './precipitation.frag?raw';
import { encodeGrid, scalePixels } from './scale.ts';

const VERTEX_SOURCE = `#version 300 es
uniform mat4 matrix;
uniform vec4 area;
out vec2 uv;
void main() {
	uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
	gl_Position = matrix * vec4(mix(area.xy, area.zw, uv), 0., 1.);
}`;

interface Resources {
	gl: WebGL2RenderingContext;
	program: WebGLProgram;
	vertexArray: WebGLVertexArrayObject;
	scale: WebGLTexture;
	frames: WebGLTexture[];
}

/** Draws the radar on the graphics card, so that it stays sharp and flows between two images. */
export class PrecipitationLayer implements CustomLayerInterface {
	readonly id = 'precipitation';
	readonly type = 'custom';

	readonly #dark: boolean;
	#map: Map | null = null;
	#resources: Resources | null = null;
	#radar: Radar | null = null;
	#time = 0;

	constructor(dark: boolean) {
		this.#dark = dark;
	}

	show(radar: Radar | null, time: number): void {
		this.#time = time;
		if (radar !== this.#radar) {
			this.#radar = radar;
			this.#upload();
		}
		this.#map?.triggerRepaint();
	}

	onAdd(map: Map, gl: WebGL2RenderingContext): void {
		this.#map = map;
		const scale = createTexture(gl);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.RGBA,
			256,
			1,
			0,
			gl.RGBA,
			gl.UNSIGNED_BYTE,
			scalePixels(this.#dark)
		);
		this.#resources = {
			gl,
			program: createProgram(gl),
			vertexArray: gl.createVertexArray(),
			scale,
			frames: []
		};
		this.#upload();
	}

	onRemove(): void {
		if (!this.#resources) return;
		const { gl, program, vertexArray, scale, frames } = this.#resources;
		for (const texture of [scale, ...frames]) gl.deleteTexture(texture);
		gl.deleteVertexArray(vertexArray);
		gl.deleteProgram(program);
		this.#resources = null;
		this.#map = null;
	}

	render: CustomLayerInterface['render'] = (_, { defaultProjectionData }) => {
		if (!this.#resources || !this.#radar) return;
		const { gl, program, vertexArray, scale, frames } = this.#resources;
		const { bounds, width, height } = this.#radar;
		const { from, to, weight } = blendAt(this.#radar.frames, this.#time);
		const northWest = MercatorCoordinate.fromLngLat([bounds.west, bounds.north]);
		const southEast = MercatorCoordinate.fromLngLat([bounds.east, bounds.south]);

		gl.useProgram(program);
		gl.bindVertexArray(vertexArray);
		[frames[from], frames[to], scale].forEach((texture, unit) => {
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, texture);
		});
		const uniform = (name: string) => gl.getUniformLocation(program, name);
		gl.uniform1i(uniform('from'), 0);
		gl.uniform1i(uniform('to'), 1);
		gl.uniform1i(uniform('scale'), 2);
		gl.uniform1f(uniform('weight'), weight);
		gl.uniform2f(uniform('size'), width, height);
		gl.uniform4f(uniform('area'), northWest.x, northWest.y, southEast.x, southEast.y);
		gl.uniformMatrix4fv(uniform('matrix'), false, defaultProjectionData.mainMatrix);
		gl.disable(gl.DEPTH_TEST);
		gl.disable(gl.STENCIL_TEST);
		gl.disable(gl.CULL_FACE);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		gl.bindVertexArray(null);
	};

	#upload(): void {
		if (!this.#resources) return;
		const { gl, frames } = this.#resources;
		for (const texture of frames) gl.deleteTexture(texture);
		this.#resources.frames = (this.#radar?.frames ?? []).map(({ grid }) => {
			const texture = createTexture(gl);
			const { width, height } = this.#radar as Radar;
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.R8,
				width,
				height,
				0,
				gl.RED,
				gl.UNSIGNED_BYTE,
				encodeGrid(grid)
			);
			return texture;
		});
	}
}

/** Creates a texture and leaves it bound, ready for its pixels. */
function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
	const texture = gl.createTexture();
	gl.activeTexture(gl.TEXTURE0);
	gl.bindTexture(gl.TEXTURE_2D, texture);
	// MapLibre changes these for its own images.
	gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
	gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	return texture;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
	const program = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX_SOURCE],
		[gl.FRAGMENT_SHADER, fragmentSource]
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) throw new Error('The graphics context is lost');
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
		gl.deleteShader(shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(gl.getProgramInfoLog(program) ?? 'The radar shader does not link');
	}
	return program;
}
