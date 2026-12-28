// Runs once per lightning: how brightly its two strokes light the clouds from inside. The lens pass
// multiplies the result with the brightness of the moment. This way the light changes in every
// frame, while the accumulated clouds stay as they are.
out vec4 fragColor;
uniform float uHaze;
/** Three points of its channel on the screen. */
uniform vec2 uFrom, uVia, uTo;

const int STEPS = 40;

/** A point inside the cloud layer that appears at `q` on the screen. */
vec3 inside(vec2 q, float height) {
	vec3 ray = viewRay(q);
	return ray * height / max(ray.y, .16);
}
/** Light from a point of the channel. Dense parts of the cloud stand dark in front of it. */
float lightFrom(vec3 source, vec3 p) {
	vec3 path = source - p;
	float d = dot(path, path);
	float between = density(p + path * .2, true, .5) + density(p + path * .55, false, 1.);
	return exp(-between * min(sqrt(d), 1.) * 1.1) * .15 / (d + .075) * exp(-d * .12);
}
void main() {
	vec2 q = gl_FragCoord.xy / uResolution;
	vec3 ray = viewRay(q);
	vec2 light = vec2(0.);
	if (ray.y > .02) {
		vec3 from = inside(uFrom, 1.5), via = inside(uVia, 1.3), to = inside(uTo, 1.6);
		float start = BOTTOM / ray.y, end = min(TOP / ray.y, start + 7.5);
		float dt = (end - start) / float(STEPS), transmittance = 1.;
		float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
		float lod = clamp(log2(start * .32), 0., 3.);
		for (int i = 0; i < STEPS; i++) {
			vec3 p = ray * (start + dt * (float(i) + dither));
			float d = density(p, true, lod);
			if (d < .003)
				continue;
			float through = exp(-d * dt * 8.5);
			// The first stroke lights one end of the channel, the second one runs on to the other.
			float middle = lightFrom(via, p);
			light += transmittance * (1. - through) * vec2(lightFrom(from, p) + middle * .5, middle * .4 + lightFrom(to, p));
			transmittance *= through;
			if (transmittance < .015)
				break;
		}
		// The dark deck behind the clouds is lit as well, so that they stand out against it.
		vec3 deck = ray * min(TOP / ray.y, start + 7.5);
		light += transmittance * .5 * vec2(lightFrom(from, deck), lightFrom(to, deck));
		light *= exp(-pow(start * mix(.075, .13, uHaze), 1.7)) * smoothstep(.02, .06, ray.y);
	}
	float bank;
	light *= 1. - .7 * mistAt(q, uHaze, bank);
	fragColor = vec4(light, 0., 1.);
}
