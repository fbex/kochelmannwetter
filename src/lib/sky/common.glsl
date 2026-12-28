// Shared by all passes that look at the sky. The renderer puts this in front of each shader.
precision highp float;
precision highp sampler3D;
uniform vec2 uResolution;

const float PI = 3.14159265;

float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * .1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float remap(float x, float a, float b, float c, float d) {
	return c + (x - a) / (b - a) * (d - c);
}
float luminance(vec3 c) {
	return dot(c, vec3(.2126, .7152, .0722));
}
/** Direction in which the camera looks at a point of the screen, from (0, 0) to (1, 1). */
vec3 viewRay(vec2 q) {
	vec2 u = (q - .5) * uResolution / min(uResolution.y, uResolution.x * 1.5);
	return normalize(vec3(u.x, u.y * .97 + .36, 1.05));
}
/** Moves sun and moon towards the centre on narrow screens, so that they stay in view. */
float narrow(float side, float limit) {
	float halfWidth = .476 * uResolution.x / min(uResolution.y, uResolution.x * 1.5);
	return side * min(1., halfWidth / limit);
}
/** Direction of the sun for the values of the scene. The sun always sets in front of the camera. */
vec3 sunDirection(float height, float side) {
	return normalize(vec3(narrow(side, .85), height * .9 + .02, 1.));
}

// Atmosphere of the earth, distances in kilometres.
const float GROUND = 6360.;
const float SPACE = 6440.;
const vec3 RAYLEIGH = vec3(.005802, .013558, .0331);
const float MIE = .004;
const vec3 OZONE = vec3(.00065, .001881, .000085);

/** Density of air, dust and ozone at a height. */
vec3 airAt(float h) {
	return vec3(exp(-h / 8.), exp(-h / 1.2), max(0., 1. - abs(h - 25.) / 15.));
}
vec3 extinction(vec3 air) {
	return RAYLEIGH * air.x + MIE * 1.11 * air.y + OZONE * air.z;
}
/** Distance from inside a sphere around the centre of the earth to its surface. */
float exitDistance(vec3 p, vec3 dir, float radius) {
	float b = dot(p, dir);
	return -b + sqrt(max(0., b * b - dot(p, p) + radius * radius));
}
/** Share of the sunlight that reaches a point: white at noon, red at dusk, none in the shadow of the earth. */
vec3 sunlightAt(vec3 p, vec3 sun) {
	float b = dot(p, sun);
	float nearest = b < 0. ? sqrt(max(0., dot(p, p) - b * b)) : GROUND + 99.;
	float lit = smoothstep(GROUND - 8., GROUND + 4., nearest);
	if (lit <= 0.)
		return vec3(0.);
	float dt = exitDistance(p, sun, SPACE) / 10.;
	vec3 depth = vec3(0.);
	for (float i = .5; i < 10.; i++)
		depth += airAt(max(0., length(p + sun * dt * i) - GROUND)) * dt;
	return lit * exp(-extinction(depth));
}
/** Opens the aperture at dusk, as an eye or a camera would. */
float exposure(vec3 sun) {
	return mix(5.2, 50., pow(smoothstep(.3, -.13, sun.y), 7.));
}
/** Each frame draws one cloud pixel in every block of this size. The same as in renderer.ts. */
const float BLOCK = 3.;
/** Catmull-Rom filter. The built-in one would blur moving clouds and show their pixels when enlarged. */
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
