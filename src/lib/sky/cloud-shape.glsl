// Shape of the clouds, shared by the passes that march through them.
uniform sampler3D uNoise;
uniform float uTime, uDrift, uClouds, uStorm;

const float BOTTOM = 1., TOP = 2.05;

/** Cloud density at a point. */
float density(vec3 p, bool detailed, float lod) {
	float y = (p.y - BOTTOM) / (TOP - BOTTOM);
	if (y < 0. || y > 1.)
		return 0.;
	vec3 q = p + vec3(uDrift, 0., 0.);
	// Large areas with more and with fewer clouds.
	float area = textureLod(uNoise, vec3(q.xz * .043, .37).xzy, 0.).r;
	float cover = clamp(uClouds * 1.02 + (area - .52) * 1.5 * (1. - uClouds * uClouds), 0., 1.);
	cover = mix(.2, mix(.72, .6, uStorm), pow(cover, 1.5));
	float shape = textureLod(uNoise, q * vec3(.23, .28, .23) + vec3(0., uTime * .0011, 0.), lod).r;
	// Flat at the bottom, round at the top. A closed cover fills the whole layer.
	shape *= smoothstep(0., .09, y) * mix(smoothstep(1.05, .25, y), smoothstep(1., .7, y), uClouds * uClouds * (1. - .7 * uStorm));
	float d = remap(shape, 1. - cover, 1., 0., 1.);
	if (d <= 0. || !detailed)
		return max(d, 0.) * 1.5;
	float fine = textureLod(uNoise, q * vec3(.93) + vec3(uTime * .003, -uTime * .005, 0.), lod).g;
	float finer = textureLod(uNoise, q.zxy * 2.9, lod + .8).g;
	fine = smoothstep(.18, .8, fine * .72 + finer * .28);
	d += .07 - mix(1. - fine, fine, smoothstep(.3, 0., y) * .8) * mix(.62, .28, smoothstep(.1, .7, d));
	return max(d, 0.) * 3.4;
}
/** How much fog and falling rain hide at a point of the screen. They drift in banks. */
float mistAt(vec2 q, float haze, out float bank) {
	bank = textureLod(uNoise, vec3(q * vec2(.55, .3) * vec2(uResolution.x / uResolution.y, 1.) + vec2(uDrift * .3, 0.), uTime * .004), 0.).r;
	return haze * smoothstep(1.15 + .7 * haze * haze, .05, q.y + (bank - .5) * .8) * mix(.5, .97, haze);
}
