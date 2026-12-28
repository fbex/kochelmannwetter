// Third pass: builds a sharp image of the clouds from the samples of the last frames.
// The wind moves all clouds along one plane, so their previous position is known exactly.
out vec4 fragColor;
uniform sampler2D uCurrent, uHistory;
uniform vec2 uJitter;
/**
 * uBlend is the share of a new sample in its own pixel. While the weather changes, uSoft is the
 * share of the whole new image instead, because old and new pixels side by side would look coarse.
 * It is 1 if there is no history.
 */
uniform float uDriftStep, uBlend, uSoft;

/** Catmull-Rom filter, sharper than the built-in one. Without it, moving clouds would blur. */
vec4 sharp(sampler2D image, vec2 q) {
	vec2 size = vec2(textureSize(image, 0)), at = q * size, centre = floor(at - .5) + .5, f = at - centre;
	vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f);
	vec2 w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
	vec2 p0 = (centre - 1.) / size, p3 = (centre + 2.) / size, p12 = (centre + w2 / w12) / size;
	vec4 sum = textureLod(image, vec2(p12.x, p0.y), 0.) * w12.x * w0.y +
						 textureLod(image, vec2(p0.x, p12.y), 0.) * w0.x * w12.y +
						 textureLod(image, p12, 0.) * w12.x * w12.y +
						 textureLod(image, vec2(p3.x, p12.y), 0.) * w3.x * w12.y +
						 textureLod(image, vec2(p12.x, p3.y), 0.) * w12.x * w3.y;
	return sum / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
}
void main() {
	vec2 q = gl_FragCoord.xy / uResolution;
	ivec2 cell = ivec2(gl_FragCoord.xy / BLOCK), last = textureSize(uCurrent, 0) - 1;
	vec2 offset = floor(gl_FragCoord.xy) - (vec2(cell) * BLOCK + uJitter);
	// Exact for the pixels that were drawn in this frame, interpolated for the others.
	vec2 at = ((floor(gl_FragCoord.xy) - uJitter) / BLOCK + .5) / vec2(last + 1);
	vec4 now = uSoft > 0. ? smoothed(uCurrent, at) : textureLod(uCurrent, at, 0.);

	// Range of the neighbours. History outside of it is out of date.
	vec4 mean = vec4(0.), square = vec4(0.);
	for (int k = 0; k < 9; k++) {
		vec4 it = texelFetch(uCurrent, clamp(cell + ivec2(k % 3, k / 3) - 1, ivec2(0), last), 0);
		mean += it / 9.;
		square += it * it / 9.;
	}
	vec4 spread = sqrt(max(square - mean * mean, 0.)) * 3. + .01;

	vec3 ray = viewRay(q);
	float distance = 1.35 / max(ray.y, .02);
	vec3 before = ray * distance + vec3(uDriftStep, 0., 0.);
	vec2 u = vec2(before.x, before.y) / before.z * 1.05;
	vec2 from = vec2(u.x, (u.y - .36) / .97) * min(uResolution.y, uResolution.x * 1.5) / uResolution + .5;
	bool known = uSoft < 1. && from.x > 0. && from.x < 1.;
	if (!known) {
		fragColor = smoothed(uCurrent, at);
		return;
	}
	vec4 past = clamp(sharp(uHistory, from), mean - spread, mean + spread);
	// Pixels next to a new one learn a little from it, distant ones nothing. This removes noise.
	float weight = uBlend * max(0., 1. - .8 * length(offset)) * (offset == vec2(0.) ? 1. : .5);
	if (uSoft > 0.)
		weight = uSoft;
	fragColor = max(mix(past, now, weight), 0.);
}
