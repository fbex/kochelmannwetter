#version 300 es
// First pass, drawn at low resolution: sky, sun, moon, stars and clouds.
precision highp float;
out vec4 fragColor;
uniform vec2 uResolution;
uniform float uTime, uSunHeight, uSunSide, uClouds, uHaze, uFlash, uWind;
uniform sampler2D uNoise;
// Smooth 3D value noise, read from a 2D texture.
float noise3(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3. - 2. * f);
	vec2 u = (i.xy + vec2(37., 17.) * i.z) + f.xy;
	vec2 r = textureLod(uNoise, (u + .5) / 256., 0.).yx;
	return mix(r.x, r.y, f.z);
}
float hash(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}
// Cloud density at a point. The cloud layer lies between y = 1.0 and y = 1.9.
float density(vec3 p, int oct) {
	float y = (p.y - 1.) / .9;
	vec3 q = p * vec3(1.15, 1.5, 1.15) + vec3(uTime * .03 * uWind, 0., uTime * .012);
	float a = .5, s = 0.;
	for (int i = 0; i < oct; i++) {
		s += a * noise3(q);
		q = q * 2.13 + vec3(3.1, 1.7, uTime * .012);
		a *= .5;
	}
	float big = noise3(vec3(p.x * .42 + uTime * .01 * uWind, 4., p.z * .42));
	float shape = smoothstep(0., .22, y) * smoothstep(1., .45, y);
	return clamp((s + big * .34 - mix(.93, .36, uClouds)) * 3.4, 0., 1.) * shape;
}
void main() {
	vec2 u = (gl_FragCoord.xy - .5 * uResolution) / min(uResolution.y, uResolution.x * 1.5);
	float screenY = gl_FragCoord.y / uResolution.y;
	vec3 ray = normalize(vec3(u.x, u.y * .97 + .36, 1.05));
	vec3 sunDir = normalize(vec3(uSunSide, uSunHeight * .9 + .05, 1.));
	// The three phases overlap: uSunHeight is 0 at the horizon.
	float day = smoothstep(-.12, .35, uSunHeight), dusk = exp(-pow((uSunHeight - .0) / .17, 2.)),
				night = 1. - smoothstep(-.3, .02, uSunHeight);
	vec3 zenith = mix(vec3(.008, .016, .05), vec3(.045, .17, .48), day) + dusk * vec3(.05, .045, .12);
	vec3 horizon = mix(vec3(.03, .055, .12), vec3(.42, .64, .86), day) + dusk * vec3(.78, .27, .09);
	float g = pow(1. - max(ray.y, 0.), 3.2);
	vec3 color = mix(zenith, horizon, g) + dusk * (1. - uClouds * .45) * vec3(1.1, .42, .1) *
																		pow(1. - max(ray.y, 0.), 9.) *
																		(.35 + .65 * exp(-abs(ray.x - sunDir.x * .6) * 1.8));
	float towardsSun = max(dot(ray, sunDir), 0.);
	color += dusk * vec3(1., .36, .12) * pow(towardsSun, 5.) * .55 + day * vec3(1., .86, .66) * pow(towardsSun, 18.) * .3;
	color += smoothstep(.99955, .9998, towardsSun) * vec3(9., 7.2, 5.) * step(-.02, uSunHeight) +
				 pow(towardsSun, 420.) * vec3(1.6, 1.2, .8) * smoothstep(-.1, .1, uSunHeight);
	// Moon and stars.
	vec3 moonDir = normalize(vec3(.17, .6, 1.));
	float towardsMoon = max(dot(ray, moonDir), 0.);
	color += night * (smoothstep(.99965, .99975, towardsMoon) * vec3(1., .98, .9) * (.55 + .6 * noise3(ray * 95.)) +
									pow(towardsMoon, 300.) * vec3(.16, .19, .27));
	vec2 starGrid = ray.xy / ray.z * 150.;
	vec2 starCell = floor(starGrid);
	float starRandom = hash(starCell);
	color += night * step(.986, starRandom) * smoothstep(.42, .0, length(fract(starGrid) - .5)) *
				 (.35 + .65 * hash(starCell + 7.)) * (.75 + .25 * sin(uTime * 2. + starRandom * 90.)) * vec3(.85, .92, 1.);
	// Closed cloud cover takes the colour out of the sky.
	vec3 grey = mix(vec3(.05, .065, .095), vec3(.42, .47, .54), day) + dusk * vec3(.17, .1, .1);
	color = mix(color, grey, smoothstep(.62, 1., uClouds) * .72);
	vec3 sunColor = mix(vec3(.09, .12, .2), vec3(1.35, 1.24, 1.08), day) + dusk * vec3(1.35, .42, .14);
	sunColor *= mix(1., .42, smoothstep(.6, 1., uClouds));
	vec3 ambient = mix(vec3(.022, .034, .065), vec3(.36, .47, .62), day) + dusk * vec3(.17, .12, .2);
	ambient *= mix(1., .62, uHaze);
	// March through the cloud layer, front to back.
	if (ray.y > .015) {
		float t0 = 1. / ray.y, t1 = 1.9 / ray.y;
		t1 = min(t1, t0 + 5.);
		float dt = (t1 - t0) / 22.;
		float t = t0 + dt * hash(gl_FragCoord.xy + fract(uTime) * 61.);
		float transmittance = 1.;
		vec3 c = vec3(0.);
		float ph = .55 + 1.5 * pow(towardsSun, 6.) + .35 * pow(towardsSun, 40.);
		for (int i = 0; i < 22; i++) {
			vec3 p = ray * t;
			float d = density(p, 5);
			if (d > .01) {
				float l = density(p + sunDir * .16, 3) + density(p + sunDir * .42, 2) * 1.3;
				float li = exp(-l * 2.6);
				float y = clamp((p.y - 1.) / .9, 0., 1.);
				vec3 e = sunColor * li * ph + ambient * (.34 + .8 * y) * (1. - .35 * d);
				// Lightning lights the clouds from inside.
				float bolt = exp(-length((p - vec3(-.6, 1.4, 3.6)) * vec3(.9, 1., .6)) * 1.1);
				e += uFlash * (vec3(1.5, 1.6, 2.3) * bolt * 2.2 + .12);
				float a = 1. - exp(-d * dt * 6.5);
				c += transmittance * a * e;
				transmittance *= 1. - a;
				if (transmittance < .03)
					break;
			}
			t += dt;
		}
		float fog = exp(-t0 * mix(.085, .2, uHaze));
		color = mix(color, color * transmittance + c, fog);
	}
	color = mix(color, grey * .9 + dusk * vec3(.05, .02, 0.), uHaze * smoothstep(.62, .1, screenY) * .45);
	// Town lights along the horizon at night.
	for (int i = 0; i < 2; i++) {
		float k = float(i);
		vec2 lg = vec2(u.x * (46. + k * 31.) + k * 3.7, (screenY - .2) * (105. + k * 60.));
		vec2 li = floor(lg);
		float lr = hash(li + 3. + k * 11.);
		vec2 jt = (vec2(hash(li + 1.), hash(li + 5.)) - .5) * .7;
		float up = exp(-max(li.y, 0.) * (.42 - .12 * k));
		float town = step(1. - .2 * up, lr) * smoothstep(.2, .02, length(fract(lg) - .5 - jt));
		color += night * town * mix(vec3(1., .5, .18), vec3(1., .86, .66), hash(li + 9.)) *
					 (.35 + .8 * hash(li + 2.));
	}
	// Stored at half brightness, the lens pass doubles it again.
	fragColor = vec4(color * .5, 1.);
}