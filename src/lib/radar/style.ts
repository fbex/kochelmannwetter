/** Quiet map style of our own for the tiles of OpenFreeMap, see docs/apis/openfreemap.md. */
import type { StyleSpecification, SymbolLayerSpecification } from 'maplibre-gl';
import type { Place } from '../weather/types.ts';

const TILES_URL = 'https://tiles.openfreemap.org/planet';

const FONT = 'Instrument Sans Variable';

const COLOURS = {
	light: {
		land: '#f1f1ec',
		wood: '#e7eae1',
		city: '#e6e5df',
		water: '#d2dbe0',
		road: '#dcdcd5',
		state: '#b3b6ba',
		country: '#8b9098',
		town: '#3c4149',
		village: '#6a6f77',
		ink: '#14171c'
	},
	dark: {
		land: '#13161c',
		wood: '#141a1e',
		city: '#1b1f27',
		water: '#080a0e',
		road: '#232831',
		state: '#3a414d',
		country: '#5d6573',
		town: '#d3d6da',
		village: '#959ba5',
		ink: '#ffffff'
	}
};

export const RADAR_AREA_SOURCE = 'radar-area';
/** The precipitation lies below everything that helps to find one's way. */
export const LAYER_ABOVE_PRECIPITATION = 'outside';

export function mapStyle(place: Place, dark: boolean): StyleSpecification {
	const colours = COLOURS[dark ? 'dark' : 'light'];
	const position = {
		type: 'Feature' as const,
		properties: { name: place.name },
		geometry: { type: 'Point' as const, coordinates: [place.longitude, place.latitude] }
	};
	const label: SymbolLayerSpecification['layout'] = {
		'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name']],
		'text-padding': 6
	};
	const halo = { 'text-halo-color': colours.land, 'text-halo-width': 1.4 };

	return {
		version: 8,
		// Without "glyphs", MapLibre draws the labels with the font of the app. It takes the weight
		// from the first name in the list, even if there is no font of that name.
		sources: {
			map: { type: 'vector', url: TILES_URL },
			place: { type: 'geojson', data: position },
			[RADAR_AREA_SOURCE]: {
				type: 'geojson',
				data: { type: 'FeatureCollection', features: [] }
			}
		},
		layers: [
			{ id: 'land', type: 'background', paint: { 'background-color': colours.land } },
			{
				id: 'wood',
				type: 'fill',
				source: 'map',
				'source-layer': 'landcover',
				filter: ['==', ['get', 'class'], 'wood'],
				paint: { 'fill-color': colours.wood }
			},
			{
				id: 'city',
				type: 'fill',
				source: 'map',
				'source-layer': 'landuse',
				filter: ['==', ['get', 'class'], 'residential'],
				paint: { 'fill-color': colours.city }
			},
			{
				id: 'water',
				type: 'fill',
				source: 'map',
				'source-layer': 'water',
				paint: { 'fill-color': colours.water }
			},
			{
				id: 'river',
				type: 'line',
				source: 'map',
				'source-layer': 'waterway',
				filter: ['==', ['get', 'class'], 'river'],
				paint: {
					'line-color': colours.water,
					'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 11, 3]
				}
			},
			{
				id: 'road',
				type: 'line',
				source: 'map',
				'source-layer': 'transportation',
				minzoom: 7,
				filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], true, false],
				paint: {
					'line-color': colours.road,
					'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.6, 11, 2.4]
				}
			},
			// Veil over the area without radar data, so that it does not look dry.
			{
				id: LAYER_ABOVE_PRECIPITATION,
				type: 'fill',
				source: RADAR_AREA_SOURCE,
				paint: { 'fill-color': colours.country, 'fill-opacity': 0.28 }
			},
			{
				id: 'state',
				type: 'line',
				source: 'map',
				'source-layer': 'boundary',
				filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
				paint: { 'line-color': colours.state, 'line-width': 1, 'line-dasharray': [3, 2] }
			},
			{
				id: 'country',
				type: 'line',
				source: 'map',
				'source-layer': 'boundary',
				filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
				paint: { 'line-color': colours.country, 'line-width': 1.4 }
			},
			{
				id: 'village-label',
				type: 'symbol',
				source: 'map',
				'source-layer': 'place',
				minzoom: 9.5,
				filter: ['==', ['get', 'class'], 'village'],
				layout: {
					...label,
					'text-font': [FONT],
					'text-size': 12,
					'symbol-sort-key': ['get', 'rank']
				},
				paint: { ...halo, 'text-color': colours.village }
			},
			{
				id: 'town-label',
				type: 'symbol',
				source: 'map',
				'source-layer': 'place',
				filter: [
					'all',
					['match', ['get', 'class'], ['city', 'town'], true, false],
					// The place has a label of its own next to its marker.
					['!=', ['coalesce', ['get', 'name:de'], ['get', 'name']], place.name]
				],
				layout: {
					...label,
					'text-font': ['Semibold', FONT],
					'text-size': [
						'interpolate',
						['linear'],
						['zoom'],
						6,
						['match', ['get', 'class'], 'city', 13, 11],
						11,
						['match', ['get', 'class'], 'city', 19, 15]
					],
					'symbol-sort-key': ['get', 'rank']
				},
				paint: { ...halo, 'text-color': colours.town }
			},
			{
				id: 'place',
				type: 'circle',
				source: 'place',
				paint: {
					'circle-radius': 6,
					'circle-color': colours.land,
					'circle-stroke-color': colours.ink,
					'circle-stroke-width': 3
				}
			},
			{
				id: 'place-label',
				type: 'symbol',
				source: 'place',
				layout: {
					'text-field': ['get', 'name'],
					'text-font': ['Bold', FONT],
					'text-size': 16,
					'text-anchor': 'bottom',
					'text-offset': [0, -0.8]
				},
				paint: { ...halo, 'text-color': colours.ink }
			}
		]
	};
}
