# Architecture

> **Status: in progress.** The base of the app exists: place search, favourites, current weather, forecast, alerts and the rain radar. The retro theme is not built yet. This document is completed when version 1 is finished.

## Overview

The app consists of static files and runs entirely in the browser. Version 1 has no backend of its own.

```mermaid
flowchart LR
  subgraph Browser
    UI[User interface] <--> A[Weather adapter]
    UI <--> S[(Local storage)]
  end
  A <--> OM[Open-Meteo<br>forecast, place search]
  A <--> BS[Bright Sky<br>alerts, radar]
  UI --> OF[OpenFreeMap<br>base map of the radar]
```

- **User interface:** only knows the app's own data model, never an API response. All visible text is German.
- **Weather adapter:** calls the APIs and translates their responses into the app's data model. API addresses, field names and weather codes appear only here.
- **Local storage:** favourites, last selected place and theme.

## Structure

| Path                        | Purpose                                                                         |
| --------------------------- | ------------------------------------------------------------------------------- |
| `src/routes/+page.svelte`   | The only page. Connects state, sky and components                               |
| `src/lib/weather/`          | Weather adapter, data model and calculations without browser objects            |
| `src/lib/weather/fixtures/` | Recorded API responses for the tests                                            |
| `src/lib/sky/`              | Rendered sky: WebGL renderer, two shaders and the mapping from weather to scene |
| `src/lib/radar/`            | Map of the radar: MapLibre, map style, precipitation layer and colour scale     |
| `src/lib/state/`            | Reactive state: places, weather, theme and access to local storage              |
| `src/lib/format/`           | German number formats, times and descriptions                                   |
| `src/lib/components/`       | Svelte components                                                               |

`src/lib/weather/index.ts` is the entry point of the adapter. To replace a weather service, write a new adapter and export it there under the same name.

## From weather to sky

```mermaid
flowchart LR
  F[Forecast] --> S[sampleAt<br>weather at one moment]
  P[Sun position] --> C[sceneFrom<br>plain numbers]
  S --> C --> R[SkyRenderer<br>WebGL]
  S --> T[Text and curve]
```

- The slider on the temperature curve only changes the chosen moment. Text and sky follow from it.
- The renderer draws clouds at a low resolution and rain, snow and grading on top at full resolution. It lowers the cloud resolution on slow devices.
- It stops when the sky is out of view, the tab is hidden or the user pauses it. With reduced motion enabled in the system, it starts paused.
- Without WebGL 2, a gradient replaces the sky and everything else keeps working.
- The sun position is calculated in the app, because sunrise and sunset times have no meaning during polar day and polar night.

## Rain radar

```mermaid
flowchart LR
  B[Bright Sky<br>polar stereographic] --> A[fetchRadar<br>Web Mercator]
  A --> L[Precipitation layer<br>WebGL]
  A --> T[Precipitation at the place<br>text and timeline]
  O[OpenFreeMap] --> M[MapLibre] --> L
```

- The radar is offered for places in Germany. For the location of the device, whose country is unknown, the answer to the alerts decides.
- MapLibre, the map and the radar images load when the radar is opened. MapLibre is by far the largest part of the app, about 400 kB compressed.
- The graphics card colours the images, smooths the 1 km squares and blends between two images. The map stays sharp at every zoom level, and playing costs next to nothing.
- The precipitation at the place forms the horizon of the map, as the temperature curve does for the sky. Map, timeline and legend share one colour scale, `src/lib/radar/scale.ts`.
- `src/lib/radar/map.ts` is the entry point to everything that needs MapLibre. Always import it dynamically.

## Adapter rules

1. It uses `fetch` only and no browser objects such as `window` or `localStorage`, so that it can later run on a server unchanged.
2. Units, time zones and weather codes are converted here, not in the user interface.
3. If Bright Sky fails, the forecast stays usable. The user interface then says that alerts are currently unavailable. A failure must never look like "no alerts".
4. The same goes for the radar: missing or old images must never look like dry weather.
5. Tests run against recorded responses, not against the live APIs.

## Decisions

### No backend in version 1

- Neither API needs a key, and both allow requests from the browser.
- Open-Meteo counts requests per IP address. On shared servers, other apps use up the same limit ([discussion](https://github.com/open-meteo/open-meteo/discussions/853)). A test from a cloud environment on 2026-12-27 failed for exactly this reason, while the same request from a private connection succeeded.
- The adapter is what makes the API replaceable, not a server.

Reconsider this as soon as an API requires a secret key or a proxy, push alerts are added, or visitors' IP addresses should no longer reach the weather services.

### SvelteKit instead of Svelte with Vite only

- The Svelte team [recommends SvelteKit](https://svelte.dev/docs/svelte/getting-started) for new projects. It is built on Vite.
- Switching later would change the project structure and routing.
- The page is prerendered, because a pure single-page app [shows content later](https://svelte.dev/docs/kit/single-page-apps).

### Cloudflare Workers for hosting

- Static files are [free and unlimited](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations).
- With `worker: false`, the [Cloudflare adapter](https://svelte.dev/docs/kit/adapter-cloudflare) builds static files only. Without that option, server functions become possible in the same project.
- Settings and steps are described in [Deployment](deployment.md).

### MapLibre for the radar

- Moving a map with mouse, touch and keyboard is hard to get right. MapLibre does it, needs no key and is open source.
- It draws vector tiles, so the map has our own colours in light and dark mode.
- A layer of our own shows the radar, because the grid is not made of finished images.
- The base map comes from [OpenFreeMap](apis/openfreemap.md).

### Other tools

| Purpose       | Tool                                               |
| ------------- | -------------------------------------------------- |
| Language      | TypeScript                                         |
| Unit tests    | Vitest                                             |
| Browser tests | Playwright                                         |
| CI            | GitHub Actions                                     |
| Styling       | CSS custom properties, one set of values per theme |
| Charts        | Own SVG, no library                                |

### Coverage only for the logic

- Vitest requires 90 % line coverage for the weather adapter, the formats and the mapping from weather to sky. This code needs no browser and is cheap to test.
- Components, state and the renderer have no minimum. The browser tests cover them by what a user can do. Merging both kinds of coverage would need code of our own and says little about the quality of the tests.

### Old page

The new app replaces the old joke page. Its last version, including the retro theme, is commit [`39bbb5b`](https://github.com/fbex/kochelmannwetter/tree/39bbb5b) and serves as the template for the later retro theme.

## Privacy

- The location is requested only after a click and is rounded before any request.
- The IP address and rounded coordinates are sent to Open-Meteo and Bright Sky. The footer says so.
- Opening the radar also sends the IP address to OpenFreeMap. The requested tiles reveal the visible map section. The radar says so.
- Bright Sky is only asked for places in Germany or when the country is unknown.
- Fonts are served by the app itself.
- No tracking, no cookies, no accounts.
