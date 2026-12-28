// First pass: light scattered by clear air, without sun, moon and stars. It has no fine
// details, so a small image is enough. Drawn only when the sun moves.
out vec4 fragColor;
uniform float uSunHeight, uSunSide;

void main() {
	vec3 ray = viewRay(gl_FragCoord.xy / uResolution);
	// The curve covers the ground. Below the horizon, the sky just continues.
	ray = normalize(vec3(ray.x, max(ray.y, .025), ray.z));
	vec3 sun = sunDirection(uSunHeight, uSunSide);
	float cosine = dot(ray, sun);
	float rayleighPhase = 3. / (16. * PI) * (1. + cosine * cosine);
	const float g = .76;
	float miePhase = 3. / (8. * PI) * (1. - g * g) * (1. + cosine * cosine) /
									 ((2. + g * g) * pow(1. + g * g - 2. * g * cosine, 1.5));

	vec3 origin = vec3(0., GROUND + .3, 0.);
	float distance = exitDistance(origin, ray, SPACE);
	vec3 depth = vec3(0.), light = vec3(0.);
	// Light that was scattered more than once comes from everywhere and fills the shadow of the earth.
	vec3 diffuse = smoothstep(-.22, .12, sun.y) * vec3(.03, .034, .046) * mix(.22, 1., smoothstep(-.12, .12, sun.y));
	float previous = 0.;
	for (float i = 1.; i <= 28.; i++) {
		// Short steps near the ground, where the air is dense.
		float t = distance * pow(i / 28., 2.);
		float dt = t - previous;
		vec3 p = origin + ray * (previous + dt * .5);
		vec3 air = airAt(length(p) - GROUND);
		depth += air * dt * .5;
		vec3 sunlight = sunlightAt(p, sun);
		vec3 scattered = RAYLEIGH * air.x * rayleighPhase + MIE * air.y * (miePhase * .7);
		light += exp(-extinction(depth)) * (sunlight * scattered + diffuse * (RAYLEIGH * air.x + MIE * air.y)) * dt;
		depth += air * dt * .5;
		previous = t;
	}
	light *= exposure(sun);
	// The afterglow stays along the horizon for a while after sunset.
	float afterglow = smoothstep(.1, -.02, sun.y) * smoothstep(-.24, -.05, sun.y);
	float side = .5 + .5 * dot(normalize(ray.xz), normalize(sun.xz));
	light += afterglow * pow(side, 6.) * (vec3(.95, .3, .07) * exp(-ray.y * 11.) + vec3(.32, .1, .13) * exp(-ray.y * 4.));
	// What remains at night: a deep blue that is a little brighter near the horizon.
	float night = smoothstep(.02, -.2, sun.y);
	light += night * mix(vec3(.0035, .007, .02), vec3(.018, .03, .062), pow(1. - max(ray.y, 0.), 4.));
	fragColor = vec4(light, 1.);
}
