/**
 * Entry point of the weather adapter. To replace a weather service, write a
 * new adapter and export it here under the same name.
 */
export { fetchAlerts } from './bright-sky.ts';
export { fetchRadar } from './bright-sky-radar.ts';
export { fetchForecast, fetchPlace, FORECAST_ORIGIN, searchPlaces } from './open-meteo.ts';
export { fetchAirQuality } from './open-meteo-air.ts';
export * from './types.ts';
