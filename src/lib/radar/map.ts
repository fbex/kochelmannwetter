/** The only module that loads MapLibre. Import it dynamically, the library is large. */
import { Map, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Place, Radar } from '../weather/types.ts';
import { PrecipitationLayer } from './precipitation-layer.ts';
import { LAYER_ABOVE_PRECIPITATION, mapStyle, RADAR_AREA_SOURCE } from './style.ts';

// MapLibre looks for its worker next to its own file, which the build renames.
setWorkerUrl(workerUrl);

const START_ZOOM = 7.6;

interface Options {
	container: HTMLElement;
	place: Place;
	dark: boolean;
	label: string;
	/** The base map cannot be loaded. The precipitation stays visible. */
	onbasemaperror: () => void;
}

export class RadarMap {
	readonly #map: Map;
	readonly #place: Place;
	readonly #precipitation: PrecipitationLayer;
	#radar: Radar | null = null;

	/** Throws if the browser does not support WebGL 2. */
	constructor({ container, place, dark, label, onbasemaperror }: Options) {
		this.#place = place;
		this.#precipitation = new PrecipitationLayer(dark);
		this.#map = new Map({
			container,
			style: mapStyle(place, dark),
			center: [place.longitude, place.latitude],
			zoom: START_ZOOM,
			minZoom: 5,
			maxZoom: 11,
			maxPitch: 0,
			dragRotate: false,
			pitchWithRotate: false,
			// The credits are part of the page, see RadarDialog.svelte.
			attributionControl: false,
			locale: { 'Map.Title': label }
		});
		this.#map.touchZoomRotate.disableRotation();
		this.#map.keyboard.disableRotation();
		this.#map.on('error', ({ error }) => {
			console.error(error);
			onbasemaperror();
		});
		// "load" would wait for the tiles, but the radar has to show without them.
		this.#map.once('style.load', () => {
			this.#map.addLayer(this.#precipitation, LAYER_ABOVE_PRECIPITATION);
			this.#outline();
		});
	}

	show(radar: Radar | null, time: number): void {
		this.#precipitation.show(radar, time);
		if (radar === this.#radar) return;
		this.#radar = radar;
		this.#outline();
	}

	zoom(steps: number): void {
		this.#map.easeTo({ zoom: this.#map.getZoom() + steps });
	}

	centre(): void {
		this.#map.easeTo({
			center: [this.#place.longitude, this.#place.latitude],
			zoom: START_ZOOM
		});
	}

	destroy(): void {
		this.#map.remove();
	}

	/** Covers the world except for the area of the radar images. */
	#outline(): void {
		const source = this.#map.getSource<GeoJSONSource>(RADAR_AREA_SOURCE);
		if (!source || !this.#radar) return;
		const { west, south, east, north } = this.#radar.bounds;
		const ring = (w: number, s: number, e: number, n: number) => [
			[w, s],
			[e, s],
			[e, n],
			[w, n],
			[w, s]
		];
		void source.setData({
			type: 'Feature',
			properties: {},
			geometry: {
				type: 'Polygon',
				coordinates: [ring(-180, -85, 180, 85), ring(west, south, east, north)]
			}
		});
	}
}
