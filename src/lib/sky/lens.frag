#version 300 es
// Second pass, drawn at full resolution: rain on glass, snow and colour grading.
precision highp float;
out vec4 fragColor;
uniform vec2 uResolution;
uniform float uTime, uRain, uSnow, uWind, uFlash, uDark;
uniform sampler2D uSky;
float hash(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}
// Small drops that sit on the glass, grow and dry up.
// Returns the offset from the centre (xy) and the coverage (z).
vec3 restingDrop(vec2 u, float k, float amt, float sd) {
	vec2 g = u * k, i = floor(g), f = fract(g) - .5;
	float r = hash(i + sd), q = hash(i + sd + 4.7);
	if (r > amt)
		return vec3(0.);
	float life = fract(uTime * .035 * (.4 + q) + q * 7.);
	float rad = (.1 + .26 * q) * smoothstep(0., .12, life) * smoothstep(1., .75, life);
	vec2 c = (vec2(hash(i + 1.3 + sd), hash(i + 2.9 + sd)) - .5) * (1. - 2. * rad);
	vec2 d = (f - c) * vec2(1.08, 1. - .12 * q);
	float l = length(d);
	return vec3(d / max(rad, .001), smoothstep(rad, rad * .72, l));
}
// Drops that run down the glass and leave a clear trail.
vec3 runningDrop(vec2 u, float k, float sd, float amt, out float trail) {
	float cx = floor(u.x * k);
	float r = hash(vec2(cx, sd));
	trail = 0.;
	vec3 best = vec3(0.);
	if (r > amt)
		return best;
	float sp = .05 + .09 * hash(vec2(cx, sd + 1.));
	float t = uTime * sp + r * 13.;
	float tt = t + .045 * sin(t * 17.) + .03 * sin(t * 31.);
	float y = 1.25 - fract(tt) * 1.6;
	float cyc = floor(tt);
	float x = (cx + .5 + .42 * (hash(vec2(cx, cyc + sd)) - .5)) / k;
	x += .0045 * sin(u.y * 38. + r * 40.) + .003 * sin(u.y * 91.);
	vec2 d = vec2(u.x - x, u.y - y);
	float rad = .0085 + .008 * hash(vec2(cx, cyc));
	vec2 e = d * vec2(1., d.y > 0. ? .62 : 1.);
	float l = length(e);
	best = vec3(e / rad, smoothstep(rad, rad * .75, l));
	float above = smoothstep(0., .02, d.y) * smoothstep(.5, .0, d.y);
	float w = rad * .62 * (1. - d.y * 1.1);
	trail = above * smoothstep(w, w * .4, abs(d.x));
	float by = u.y * 46., bi = floor(by);
	float br = rad * .42 * hash(vec2(bi, cx)) * above;
	vec2 bd = vec2(d.x, (fract(by) - .5) / 46.);
	float bl = length(bd);
	if (br > .0008) {
		float bm = smoothstep(br, br * .6, bl);
		if (bm > best.z)
			best = vec3(bd / br, bm);
	}
	return best;
}
void main() {
	vec2 q = gl_FragCoord.xy / uResolution;
	float s = min(uResolution.y, uResolution.x * 1.6);
	vec2 u = gl_FragCoord.xy / s;
	vec2 refraction = vec2(0.);
	float dropMask = 0., tr = 0., a;
	if (uRain > .02) {
		vec3 b = restingDrop(u, 30., .16 + .5 * uRain, 0.);
		vec3 c = restingDrop(u + .31, 15., .05 + .32 * uRain, 9.);
		vec3 r = runningDrop(u, 7., 3., .25 + .75 * uRain, a);
		tr = a;
		vec3 r2 = runningDrop(u + vec2(.07, 0.), 11., 8., .75 * uRain, a);
		tr = max(tr, a);
		b = b.z > c.z ? b : c;
		b = r2.z > b.z ? r2 : b;
		b = r.z > b.z ? r : b;
		dropMask = b.z * smoothstep(.02, .2, uRain);
		refraction = b.xy * dropMask;
	}
	// Wet glass blurs the sky, trails wipe it clear.
	float blur = mix(0., 3.2, smoothstep(0., .5, uRain)) * (1. - tr * .85);
	vec3 c = textureLod(uSky, q, blur).rgb;
	// Each drop shows a small, refracted copy of the sky.
	if (dropMask > 0.) {
		vec2 rq = clamp(q - refraction * vec2(.09 * uResolution.y / uResolution.x, .13), .005, .995);
		rq.y = mix(rq.y, 1. - rq.y * .9, .35);
		vec3 d = textureLod(uSky, rq, .6).rgb * 1.22 + .006;
		float edge = smoothstep(.5, 1., length(refraction));
		d *= 1. - .42 * edge * smoothstep(-.3, .8, refraction.y);
		d += pow(max(0., 1. - length(refraction - vec2(-.34, .42)) * 2.6), 2.) * (.28 + c * .7);
		c = mix(c, d, dropMask);
	}
	c *= 2.;
	// Falling rain in three depth layers.
	if (uRain > .02) {
		for (int i = 0; i < 3; i++) {
			float k = float(i);
			vec2 p = u;
			p.x += p.y * (.06 + .05 * uWind);
			p *= vec2(58. + k * 34., 2.1 + k * .9);
			p.y += uTime * (5.2 + k * 1.6);
			float cc = floor(p.x);
			p.y += hash(vec2(cc, k)) * 9.;
			float z = hash(vec2(cc, floor(p.y)));
			float l = smoothstep(.42, .0, abs(fract(p.x) - .5)) * smoothstep(0., .1, fract(p.y)) *
								smoothstep(.34, .1, fract(p.y));
			c += step(1. - .34 * uRain, z) * l * (.05 + c * .24) * (1. - k * .22);
		}
	}
	// Snowflakes in seven depth layers.
	if (uSnow > .02) {
		for (int i = 0; i < 7; i++) {
			float k = float(i), z = 5. + k * 3.6;
			vec2 p = u * z;
			p.y += uTime * (.95 - .02 * k) * (1. + .2 * sin(k));
			p.x += sin(uTime * .35 + p.y * .55 + k) * .55 - uTime * .22 * uWind;
			vec2 g = floor(p);
			float r = hash(g + k * 13.);
			vec2 f = fract(p) - .5 - (vec2(hash(g + k), hash(g + k + 5.)) - .5) * .6;
			float rad = .05 + .075 * r;
			float soft = i < 2 ? .9 : .55;
			c += step(1. - .5 * uSnow, r) * smoothstep(rad, rad * (1. - soft), length(f)) *
					 (i < 2 ? .34 : .8 - .07 * k) * (.35 + c * .8);
		}
	}
	c += uFlash * .05 * vec3(.8, .9, 1.2);
	// Darken bright areas behind the text so that white text stays readable.
	float scrim = smoothstep(1., .34, length((q - vec2(.05, .76)) * vec2(min(uResolution.x / uResolution.y, 1.1), 1.)));
	scrim = max(scrim, smoothstep(.62, 1., q.y) * .9);
	float luminance = dot(c, vec3(.3, .6, .1));
	c *= .92 / (1. + luminance * (scrim * 6.2 + .06));
	c = max(mix(vec3(dot(c, vec3(.3, .6, .1))), c, 1.32), 0.);
	// Dimmed in dark mode, then tone mapping, gamma and film grain.
	c *= mix(1., .72, uDark);
	c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
	c = pow(clamp(c, 0., 1.), vec3(.4545));
	c += (hash(gl_FragCoord.xy + fract(uTime) * 97.) - .5) * .022;
	fragColor = vec4(c, 1.);
}