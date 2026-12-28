// Second pass: marches through the clouds. Each frame draws every second pixel per axis at a
// different offset, the accumulate pass collects them. Stores the light of the clouds (rgb) and
// how much of the sky shines through (a).
flat in vec3 vSunOnClouds;
out vec4 fragColor;
uniform sampler3D uNoise;
uniform sampler2D uAtmosphere;
uniform vec2 uJitter;
uniform float uTime, uFrame, uSunHeight, uSunSide, uClouds, uHaze, uFlash, uDrift;

const float BOTTOM = 1., TOP = 2.05;
const int STEPS = 44;

/** Cloud density at a point. */
float density(vec3 p, bool detailed, float lod) {
	float y = (p.y - BOTTOM) / (TOP - BOTTOM);
	if (y < 0. || y > 1.)
		return 0.;
	vec3 q = p + vec3(uDrift, 0., 0.);
	// Large areas with more and with fewer clouds.
	float area = textureLod(uNoise, vec3(q.xz * .043, .37).xzy, 0.).r;
	float cover = clamp(uClouds * 1.02 + (area - .52) * 1.5 * (1. - uClouds * uClouds), 0., 1.);
	cover = mix(.2, .72, pow(cover, 1.5));
	float shape = textureLod(uNoise, q * vec3(.23, .28, .23) + vec3(0., uTime * .0011, 0.), lod).r;
	// Flat at the bottom, round at the top. A closed cover fills the whole layer.
	shape *= smoothstep(0., .09, y) * mix(smoothstep(1.05, .25, y), smoothstep(1., .7, y), uClouds * uClouds);
	float d = remap(shape, 1. - cover, 1., 0., 1.);
	if (d <= 0. || !detailed)
		return max(d, 0.) * 1.5;
	float fine = textureLod(uNoise, q * vec3(.93) + vec3(uTime * .003, -uTime * .005, 0.), lod + .4).g;
	float finer = textureLod(uNoise, q.zxy * 2.9, lod + 1.7).g;
	fine = smoothstep(.18, .8, fine * .72 + finer * .28);
	d += .07 - mix(1. - fine, fine, smoothstep(.3, 0., y) * .8) * mix(.62, .28, smoothstep(.1, .7, d));
	return max(d, 0.) * 3.4;
}
float henyeyGreenstein(float cosine, float g) {
	return (1. - g * g) / pow(1. + g * g - 2. * g * cosine, 1.5) / (4. * PI);
}
void main() {
	vec2 pixel = (floor(gl_FragCoord.xy) * 2. + uJitter + .5) / (uResolution);
	vec3 ray = viewRay(pixel);
	vec3 sun = sunDirection(uSunHeight, uSunSide);
	vec3 sky = textureLod(uAtmosphere, pixel, 0.).rgb;
	vec3 zenith = textureLod(uAtmosphere, vec2(.5, .98), 0.).rgb;
	vec3 horizon = textureLod(uAtmosphere, vec2(.5 + uSunSide * .3, .12), 0.).rgb;
	float night = smoothstep(0., -.16, sun.y);
	float closed = smoothstep(.55, 1., uClouds);

	vec3 sunColor = vSunOnClouds * exposure(sun) * .82 * smoothstep(-.12, .03, sun.y);
	sunColor *= mix(1., .42, closed);
	vec3 moonColor = night * vec3(.03, .042, .07);
	vec3 ambient = mix(zenith, horizon, .4) * 1.3;
	ambient = mix(ambient, vec3(luminance(ambient)) * vec3(.9, 1., 1.14), closed * .8) * mix(1., 1.25, closed);
	ambient += smoothstep(.25, 0., sun.y) * smoothstep(-.2, 0., sun.y) * vec3(.05, .05, .13);
	ambient += night * vec3(.006, .009, .016);
	// Towns light the clouds from below.
	vec3 town = night * vec3(.035, .02, .009);

	vec3 light = vec3(0.);
	float transmittance = 1., clear = 0.;
	if (ray.y > .02) {
		float cosine = dot(ray, sun);
		float start = BOTTOM / ray.y, end = min(TOP / ray.y, start + 7.5);
		float dt = (end - start) / float(STEPS);
		// Interleaved gradient noise, shifted each frame, hides the steps.
		float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uFrame * .61803399);
		float lod = clamp(log2(start * .32), 0., 3.);
		float phase1 = mix(henyeyGreenstein(cosine, -.18), henyeyGreenstein(cosine, .72), .55) * 4. * PI;
		float phase2 = mix(henyeyGreenstein(cosine, -.09), henyeyGreenstein(cosine, .36), .55) * 4. * PI;
		for (int i = 0; i < STEPS; i++) {
			float t = start + dt * (float(i) + dither);
			vec3 p = ray * t;
			float d = density(p, true, lod);
			if (d > .003) {
				float shadow = 0.;
				shadow += density(p + sun * .05, true, lod) * .07;
				shadow += density(p + sun * .14, false, lod + .5) * .13;
				shadow += density(p + sun * .32, false, lod + 1.) * .24;
				shadow += density(p + sun * .7, false, lod + 1.5) * .4;
				shadow *= 14.;
				// Clouds above block the light of the sky. This shapes the lower side.
				float roof = density(p + vec3(0., .16, 0.), true, lod + .5) + density(p + vec3(0., .4, 0.), false, lod + 1.);
				float open = exp(-roof * 1.1);
				float y = clamp((p.y - BOTTOM) / (TOP - BOTTOM), 0., 1.);
				// Light that is scattered several times reaches deeper into the cloud.
				float direct = exp(-shadow) * phase1 + .5 * exp(-shadow * .35) * phase2 + .18 * exp(-shadow * .1);
				// Thin edges scatter little light towards the viewer.
				direct *= mix(1., 1. - exp(-d * 9.), .5);
				vec3 glow = (sunColor + moonColor) * direct * .52 + ambient * (.22 + .95 * open) + town * (1. - y);
				// Lightning lights the clouds from inside.
				float bolt = exp(-length((p - vec3(.9, 1.4, 3.4)) * vec3(.9, 1., .6)) * 1.1);
				glow += uFlash * (vec3(1.5, 1.6, 2.3) * bolt * 1.6 + .05);
				float through = exp(-d * dt * 8.5);
				light += transmittance * (1. - through) * glow;
				transmittance *= through;
				if (transmittance < .015) {
					transmittance = 0.;
					break;
				}
			}
		}
		// Distant clouds fade into the colour of the air in front of them.
		clear = exp(-pow(start * mix(.075, .13, uHaze), 1.7));
		clear *= smoothstep(.02, .06, ray.y);
		light *= clear;
		transmittance = mix(1., transmittance, clear);

		// Thin ice clouds high above, combed by the wind.
		vec2 q = ray.xz / ray.y * 3.2 + vec2(uDrift * .6, 0.);
		q.y += sin(q.x * .35) * .5;
		float veil = textureLod(uNoise, vec3(q * vec2(.06, .11), .2), 0.).r;
		float strands = textureLod(uNoise, vec3(q * vec2(.1, .34) + veil * .5, .6), 0.).g;
		float ice = smoothstep(.42, .85, veil) * smoothstep(.2, .8, strands) * smoothstep(0., .25, ray.y);
		ice *= .34 * smoothstep(.02, .3, uClouds) * exp(-3. / ray.y * .05);
		light += transmittance * ice * (sunColor * (.35 + .22 * phase2) + ambient * .5 + moonColor);
		transmittance *= 1. - ice * .8;
	}
	// A closed cover reaches down to the horizon.
	float cover = smoothstep(.5, .9, uClouds) * (1. - clear) * transmittance;
	light += cover * mix(sky, vec3(luminance(ambient) + luminance(sunColor) * .12) * vec3(.93, 1., 1.1), mix(.12, .7, smoothstep(-.02, .25, sun.y) + night)) * .85;
	transmittance -= cover;
	// Fog and falling rain hide what is far away. Fog drifts in banks.
	vec3 grey = mix(sky, vec3(luminance(ambient)) * vec3(.95, 1., 1.07), mix(.3, .65, smoothstep(-.02, .25, sun.y))) + town * .6;
	float bank = textureLod(uNoise, vec3(pixel * vec2(.55, .3) * vec2(uResolution.x / uResolution.y, 1.) + vec2(uDrift * .3, 0.), uTime * .004), 0.).r;
	float mist = uHaze * smoothstep(1.15 + .7 * uHaze * uHaze, .05, pixel.y + (bank - .5) * .8) * mix(.5, .97, uHaze);
	light = mix(light, grey * (.8 + .35 * bank) * mix(1., 1.3, uHaze * uHaze), mist);
	transmittance *= 1. - mist;
	fragColor = vec4(light, transmittance);
}
