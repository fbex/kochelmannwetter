// Runs once: fills one slice of a tileable 3D texture with the shapes of clouds.
// Red holds large billows, green small ones that fray the edges.
precision highp float;
out vec4 fragColor;
uniform float uSize, uSlice;

vec3 random(vec3 cell, float period) {
	uvec3 q = uvec3(mod(cell, period)) * uvec3(1597334673u, 3812015801u, 2798796415u) + uint(period);
	uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
	n ^= n >> 15;
	return vec3((uvec3(n) * uvec3(1597334673u, 3812015801u, 2798796415u)) >> 8) / 16777215.;
}
float perlin(vec3 p, float period) {
	p *= period;
	vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
	float result = 0.;
	for (int k = 0; k < 8; k++) {
		vec3 corner = vec3(k & 1, (k >> 1) & 1, k >> 2);
		vec3 weight = mix(1. - u, u, corner);
		result += weight.x * weight.y * weight.z * dot(random(i + corner, period) * 2. - 1., f - corner);
	}
	return result;
}
/** 1 in the centre of a cell, 0 at its edge. */
float worley(vec3 p, float period) {
	p *= period;
	vec3 i = floor(p), f = fract(p);
	float nearest = 1.;
	for (int k = 0; k < 27; k++) {
		vec3 cell = vec3(k % 3, (k / 3) % 3, k / 9) - 1.;
		vec3 d = cell + random(i + cell, period) - f;
		nearest = min(nearest, dot(d, d));
	}
	return 1. - sqrt(nearest);
}
void main() {
	vec3 p = vec3(gl_FragCoord.xy, uSlice + .5) / uSize;
	float smoke = 0., amplitude = .5;
	for (float period = 4.; period < 40.; period *= 2.) {
		smoke += amplitude * perlin(p, period);
		amplitude *= .55;
	}
	smoke = clamp(smoke * 1.15 + .5, 0., 1.);
	float w4 = worley(p, 4.), w8 = worley(p, 8.), w16 = worley(p, 16.), w28 = worley(p, 28.);
	float billows = w4 * .625 + w8 * .25 + w16 * .125;
	fragColor = vec4(clamp((smoke - billows + 1.) / (2. - billows) * .55 + billows * .5, 0., 1.),
									 w8 * .55 + w16 * .3 + w28 * .15, 0., 1.);
}
