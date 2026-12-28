#version 300 es
precision highp float;

uniform sampler2D from;
uniform sampler2D to;
uniform sampler2D scale;
uniform float weight;
uniform vec2 size;

in vec2 uv;
out vec4 colour;

/*
 * Bicubic B-spline from four linear samples (GPU Gems 2, chapter 20). Linear
 * interpolation alone shows the squares of the radar grid as diamonds.
 */
float smoothly(sampler2D grid) {
	vec2 position = uv * size - 0.5;
	vec2 f = fract(position);
	vec2 centre = position - f;

	vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6.;
	vec2 w1 = (4. - 6. * f * f + 3. * f * f * f) / 6.;
	vec2 w3 = f * f * f / 6.;
	vec2 w2 = 1. - w0 - w1 - w3;

	vec2 low = w0 + w1;
	vec2 high = w2 + w3;
	vec2 a = (centre - 0.5 + w1 / low) / size;
	vec2 b = (centre + 1.5 + w3 / high) / size;

	return low.y * (low.x * texture(grid, a).r + high.x * texture(grid, vec2(b.x, a.y)).r) +
		high.y * (low.x * texture(grid, vec2(a.x, b.y)).r + high.x * texture(grid, b).r);
}

void main() {
	float value = mix(smoothly(from), smoothly(to), weight);
	vec4 ramp = texture(scale, vec2((value * 255. + 0.5) / 256., 0.5));
	// MapLibre expects colours multiplied by their alpha.
	colour = vec4(ramp.rgb * ramp.a, ramp.a);
}
