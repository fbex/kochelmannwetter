// Last pass, drawn at the full resolution of the display: sun, moon and stars, the clouds in
// front of them, rain on glass, snow and colour grading.
flat in vec3 vSunOnGround;
out vec4 fragColor;
uniform sampler2D uAtmosphere, uClouds, uLightning;
uniform float uTime, uSunHeight, uSunSide, uMoon, uRain, uSnow, uWind, uStorm, uDark, uWide;
/** Brightness of the two strokes of a lightning. */
uniform vec2 uFlash;

vec3 stars(vec3 ray, float pixel) {
	vec2 at = ray.xy / ray.z + uSeed * vec2(3.7, 1.3);
	vec3 sum = vec3(0.);
	for (float k = 0.; k < 3.; k++) {
		vec2 grid = at * (26. + k * 34.) + k * 17.3, cell = floor(grid);
		float random = hash(cell + k * 31.);
		vec2 offset = (vec2(hash(cell + 3.1), hash(cell + 8.7)) - .5) * .8;
		float d = length(fract(grid) - .5 - offset) / (26. + k * 34.);
		// Few bright stars, many faint ones. None is smaller than a pixel.
		float magnitude = pow(random, 26. - k * 4.) * (2. - k * .5);
		float radius = max(pixel * .75, .00085 * magnitude);
		float core = exp(-d * d / (radius * radius) * .7) + .05 * magnitude * exp(-d / radius * .5);
		float twinkle = .82 + .18 * sin(uTime * (1.4 + random) + random * 90.);
		vec3 tint = mix(vec3(1., .8, .62), vec3(.7, .83, 1.), hash(cell + 5.5));
		sum += core * magnitude * twinkle * step(.55, hash(cell + 11.7)) * mix(vec3(1.), tint, .6);
	}
	return sum;
}
/** Lit by the sun from the side, so that it shows the true phase. */
vec4 moon(vec3 ray, vec3 direction, float pixel) {
	const float RADIUS = .036;
	// Measured on the screen, because the perspective would stretch the disc.
	vec2 d = (ray.xy / ray.z - direction.xy / direction.z) / RADIUS;
	float l = length(d);
	float disc = smoothstep(1. + pixel / RADIUS, 1. - pixel / RADIUS, l);
	vec3 normal = vec3(d, sqrt(max(0., 1. - l * l)));
	float angle = uMoon * 2. * PI;
	float lit = smoothstep(-.04, .22, dot(normal, vec3(sin(angle), .0, -cos(angle))));
	// Dark plains and bright craters.
	float plains = 0., amplitude = .55;
	vec2 p = d * 1.7 + 14.7;
	for (int i = 0; i < 5; i++) {
		vec2 c = floor(p), f = fract(p);
		f = f * f * (3. - 2. * f);
		plains += amplitude * mix(mix(hash(c), hash(c + vec2(1., 0.)), f.x),
															mix(hash(c + vec2(0., 1.)), hash(c + 1.), f.x), f.y);
		amplitude *= .5;
		p = p * 2.07 + 3.3;
	}
	float ground = mix(1., .42, smoothstep(.36, .72, plains));
	return vec4(vec3(1., .97, .9) * ground * (lit * 1.25 + .012), disc);
}
/**
 * Everything behind the glass. A higher level is blurrier. The sun itself comes separately,
 * because it stays bright where the sky is darkened.
 */
vec3 skyAt(vec2 q, float level, out vec3 disc) {
	vec3 ray = viewRay(q);
	vec3 sun = sunDirection(uSunHeight, uSunSide);
	vec3 color = textureLod(uAtmosphere, q, 0.).rgb;
	vec4 clouds = level > 0. ? textureLod(uClouds, q, level) : smoothed(uClouds, q);
	float pixel = 1. / viewUnit(1.5);
	float open = clouds.a * clouds.a;

	float night = smoothstep(-.03, -.17, sun.y);
	if (night > 0.) {
		vec3 moonDirection = normalize(vec3(narrow(.34 + uStrip * .16 + .18 * sin(uSeed * 2.4), .5), .66 + .05 * sin(uSeed * 1.7), 1.));
		vec4 lit = moon(ray, moonDirection, pixel);
		float full = .5 - .5 * cos(uMoon * 2. * PI), near = max(dot(ray, moonDirection), 0.);
		if (level == 0.)
			color += night * open * (1. - lit.a) * stars(ray, pixel) * smoothstep(.0, .3, ray.y);
		color = mix(color, color * .3 + lit.rgb, lit.a * night);
		// Thin clouds around the moon shine as well.
		vec3 halo = vec3(.5, .62, .9) * (pow(near, 900.) * .22 + pow(near, 90.) * .05) * full * night;
		color += halo;
		clouds.rgb += halo * (1. - clouds.a) * clouds.a * 4.;
	}
	float near = max(dot(ray, sun), 0.);
	float angle = acos(min(near, 1.));
	// The glare is brightest at the edge of the disc, so that the edge dissolves in light.
	float away = length(ray.xy / ray.z - sun.xy / sun.z) / .017;
	float glare = 14. * smoothstep(1.25, .75, away) + 7. * exp(-max(away - .8, 0.) * 1.6) + .35 * exp(-away * .42);
	// Behind thick clouds, the sun is only a bright spot.
	disc = vSunOnGround * glare * open;
	color += vSunOnGround * (exp(-angle * 40.) * 2. + exp(-angle * 9.) * .42) * open;
	// The glow also lies in front of the clouds.
	clouds.rgb += vSunOnGround * (exp(-angle * 22.) * .7 + exp(-angle * 7.) * .14) * (1. - clouds.a) * smoothstep(0., .5, clouds.a + .1);

	color = color * clouds.a + clouds.rgb;
	if (uFlash.x + uFlash.y > 0.) {
		// The image has half the resolution of the clouds, so it is one level blurrier already.
		vec2 strokes = (level > 1. ? textureLod(uLightning, q, level - 1.) : smoothed(uLightning, q)).rg;
		float flash = dot(strokes, uFlash);
		// White near the channel, violet and blue where the light had a long way through the cloud.
		// It is stronger by day, because it has to stand out against the daylight.
		color += flash * mix(vec3(.42, .5, 1.), vec3(1., .95, 1.), flash / (flash + .5)) * mix(2., 3.2, smoothstep(-.1, .15, uSunHeight));
	}
	return color;
}
/** Drops on glass. Returns the slope of the water surface (xy) and its coverage (z). */
vec3 restingDrops(vec2 u, float scale, float amount, float seed) {
	vec2 grid = u * scale, cell = floor(grid);
	float random = hash(cell + seed), size = hash(cell + seed + 4.7);
	if (random > amount)
		return vec3(0.);
	float life = fract(uTime * .03 * (.4 + size) + size * 7.);
	float radius = (.05 + .3 * size * size) * smoothstep(0., .1, life) * smoothstep(1., .8, life);
	vec2 centre = (vec2(hash(cell + 1.3 + seed), hash(cell + 2.9 + seed)) - .5) * (1. - 2.2 * radius);
	vec2 d = fract(grid) - .5 - centre;
	// Surface tension never makes perfect circles.
	float angle = atan(d.y, d.x);
	d *= 1. + .13 * sin(angle * 2. + random * 60.) + .06 * sin(angle * 3. + size * 40.);
	d.y *= d.y > 0. ? 1. : .86;
	float l = length(d) / max(radius, .001);
	float edge = max(scale / viewUnit(1.6) / max(radius, .001), .06);
	return vec3(d / max(radius, .001), smoothstep(1. + edge, 1. - edge, l));
}
/** Drops that run down the glass and leave a clear trail. */
vec3 runningDrops(vec2 u, float scale, float seed, float amount, inout float trail) {
	float column = floor(u.x * scale), random = hash(vec2(column, seed));
	if (random > amount)
		return vec3(0.);
	float t = uTime * (.04 + .08 * hash(vec2(column, seed + 1.))) + random * 13.;
	t += .045 * sin(t * 17.) + .03 * sin(t * 31.);
	float y = 1.25 - fract(t) * 1.6, cycle = floor(t);
	float x = (column + .5 + .42 * (hash(vec2(column, cycle + seed)) - .5)) / scale;
	x += .0045 * sin(u.y * 38. + random * 40.) + .002 * sin(u.y * 91.);
	vec2 d = vec2(u.x - x, u.y - y);
	float radius = .006 + .007 * hash(vec2(column, cycle));
	vec2 shape = d * vec2(1., d.y > 0. ? .55 : 1.);
	vec3 drop = vec3(shape / radius, smoothstep(radius * 1.05, radius * .93, length(shape)));
	float above = smoothstep(0., .02, d.y) * smoothstep(.5, .0, d.y), width = radius * .62 * (1. - d.y * 1.1);
	trail = max(trail, above * smoothstep(width, width * .4, abs(d.x)));
	// Beads that the drop leaves behind.
	float row = floor(u.y * 46.), bead = radius * .45 * hash(vec2(row, column)) * above;
	vec2 b = vec2(d.x, (fract(u.y * 46.) - .5) / 46.);
	if (bead > .0006 && drop.z == 0.)
		drop = vec3(b / bead, smoothstep(bead * 1.1, bead * .85, length(b)));
	return drop;
}
void main() {
	vec2 q = gl_FragCoord.xy / uResolution;
	float size = viewUnit(1.6);
	vec2 u = gl_FragCoord.xy / size;

	vec3 drop = vec3(0.);
	float trail = 0.;
	if (uRain > .02) {
		drop = restingDrops(u, 34., .12 + .4 * uRain, 0.);
		vec3 fine = restingDrops(u + .31, 90., .25 + .4 * uRain, 9.);
		vec3 large = restingDrops(u + .57, 11., .1 + .3 * uRain, 5.);
		drop = fine.z > drop.z ? fine : drop;
		drop = large.z > drop.z ? large : drop;
		vec3 running = runningDrops(u, 7., 3., .2 + .7 * uRain, trail);
		drop = running.z > .1 ? running : drop;
		running = runningDrops(u + vec2(.07, 0.), 11., 8., .7 * uRain, trail);
		drop = running.z > .1 ? running : drop;
		drop.z *= smoothstep(.02, .1, uRain);
	}
	// Wet glass blurs the sky a little, trails wipe it clear.
	vec3 disc, lensDisc;
	vec3 color = skyAt(q, smoothstep(0., .6, uRain) * mix(2.6, 1., uStorm) * (1. - trail), disc);
	if (drop.z > 0.) {
		// A drop is a strong lens: it shows the sky upside down and small, bright at the bottom.
		float l = min(length(drop.xy), 1.);
		vec2 bend = drop.xy * (.35 + .65 * l * l);
		vec2 from = q - bend * vec2(.2 * uResolution.y / uResolution.x, .3);
		from.y = mix(from.y, .42, .35);
		vec3 lens = skyAt(clamp(from, .01, .99), .8, lensDisc) * 1.12;
		lens *= 1. - .62 * smoothstep(.55, 1., l) * smoothstep(-.7, .8, drop.y);
		lens += lens * .5 * smoothstep(.75, .95, l) * smoothstep(-.2, -.9, drop.y);
		float spark = smoothstep(.24, .1, length(drop.xy - vec2(-.3, .45)));
		lens += spark * (.12 + luminance(lens) * .9);
		color = mix(color, lens + lensDisc, drop.z);
		disc *= 1. - drop.z;
	}
	// Falling rain in four layers, from near and blurry to far and fine.
	if (uRain > .02) {
		for (float k = 0.; k < 4.; k++) {
			vec2 p = u;
			p.x += p.y * (.05 + .045 * uWind);
			p *= vec2(70. + k * 60., 1.7 + k * .9);
			p.y += uTime * (4.6 + k * 1.3);
			float column = floor(p.x);
			p.y += hash(vec2(column, k)) * 9.;
			float random = hash(vec2(column, floor(p.y)) + k);
			float width = max(.13, (70. + k * 60.) / size * 1.1);
			float streak = smoothstep(width, 0., abs(fract(p.x) - .5)) * smoothstep(.0, .3, fract(p.y)) * smoothstep(.36, .3, fract(p.y));
			color += step(1. - .4 * uRain, random) * streak * (.015 + color * .32) * (1. - k * .16);
		}
	}
	// Snowflakes in eight layers. The nearest ones are out of focus.
	if (uSnow > .02) {
		for (float k = 0.; k < 8.; k++) {
			float scale = 2.6 + k * k * .6 + k * 1.6;
			vec2 p = u * scale;
			p.y += uTime * (.8 + .05 * k) * (1. + .2 * sin(k * 5.));
			p.x += sin(uTime * .35 + p.y * .55 + k) * .5 - uTime * .22 * uWind;
			vec2 cell = floor(p);
			float random = hash(cell + k * 13.);
			vec2 d = fract(p) - .5 - (vec2(hash(cell + k), hash(cell + k + 5.)) - .5) * .6;
			float radius = .035 + .07 * hash(cell + k + 9.);
			float soft = k < 2. ? .95 : k < 4. ? .6 : .35;
			float flake = smoothstep(radius, radius * (1. - soft), length(d));
			color += step(1. - .55 * uSnow, random) * flake * (k < 2. ? .22 : .75 - .05 * k) * (.2 + color * .75);
		}
	}
	color += (uFlash.x + uFlash.y) * .012 * vec3(.7, .8, 1.2);

	// Darkens bright areas behind the text so that white text stays readable.
	float scrim = smoothstep(1.05, .4, length((q - vec2(.0, .74)) * vec2(min(uResolution.x / uResolution.y, 1.25), 1.)));
	scrim = max(scrim, smoothstep(.68, .95, q.y));
	// The text of a strip covers its full height, and on phones nearly its full width.
	if (uStrip > .5) {
		bool wide = uResolution.x > uResolution.y * 5.;
		scrim = smoothstep(wide ? .7 : 1.7, wide ? .4 : .7, q.x);
	}
	// The night is dark enough, and the moon should shine. Thunderclouds hide it, and lightning is bright.
	scrim *= 1. - .85 * smoothstep(-.1, -.2, uSunHeight) * (1. - uStorm);
	// They take on the colour of the clear sky, otherwise white clouds would look dirty.
	vec3 zenith = textureLod(uAtmosphere, vec2(.5, .98), 0.).rgb;
	float dimmed = 1. / (1. + luminance(color) * scrim * 8.);
	color *= dimmed * mix(vec3(1.), zenith / max(luminance(zenith), .0001), (1. - dimmed) * .42);
	color += disc;
	color *= mix(1., .8, uDark);

	// Very bright light turns white, on film as in the eye.
	float bright = luminance(color);
	color = mix(color, vec3(bright), bright / (bright + 7.));

	// Colours beyond sRGB where the display has them.
	if (uWide > .5)
		color = mat3(.8225, .0332, .0171, .1774, .9669, .0724, 0., 0., .9108) * color;
	color = max(mix(vec3(luminance(color)), color, 1.3), 0.);
	color = (color * (2.51 * color + .03)) / (color * (2.43 * color + .59) + .14);
	color = pow(clamp(color, 0., 1.), vec3(1. / 2.2));
	// Fine noise hides the steps between the colours of the display.
	color += (hash(gl_FragCoord.xy + fract(uTime) * 97.) - .5) * .012;
	fragColor = vec4(color, 1.);
}
