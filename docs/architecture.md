# Architecture

> **Status: in progress.** The base of the app exists: place search, favourites, current weather, forecast and alerts. The rain radar and the retro theme are not built yet. This document is completed when version 1 is finished.

## Overview

The app consists of static files and runs entirely in the browser. Version 1 has no backend of its own.

```mermaid
flowchart LR
  subgraph Browser
    UI[User interface] <--> A[Weather adapter]
    UI <--> S[(Local storage)]
  end
  A <--> OM[Open-Meteo<br>forecast, place search]
  A <--> BS[Bright Sky<br>alerts, radar later]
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
| `src/lib/state/`            | Reactive state: places, weather, theme and access to local storage              |
| `src/lib/format/`           | German number formats, times and descriptions                                   |
| `src/lib/components/`       | Svelte components                                                               |
| `test/`                     | Coverage of the browser tests and the merged report                             |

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

## Adapter rules

1. It uses `fetch` only and no browser objects such as `window` or `localStorage`, so that it can later run on a server unchanged.
2. Units, time zones and weather codes are converted here, not in the user interface.
3. If Bright Sky fails, the forecast stays usable. The user interface then says that alerts are currently unavailable. A failure must never look like "no alerts".
4. Tests run against recorded responses, not against the live APIs.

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

### Other tools

| Purpose       | Tool                                               |
| ------------- | -------------------------------------------------- |
| Language      | TypeScript                                         |
| Unit tests    | Vitest                                             |
| Browser tests | Playwright                                         |
| Coverage      | Vitest and Playwright, merged with Istanbul        |
| CI            | GitHub Actions                                     |
| Styling       | CSS custom properties, one set of values per theme |
| Charts        | Own SVG, no library                                |

### Coverage from unit and browser tests together

- Most of the app only runs in a browser. Unit tests alone reach about a quarter of the lines, both kinds together about 95 %.
- Browser tests record what the built app runs, and source maps lead back to the source. `test/coverage-report.ts` merges both and enforces the minimum. Shaders are not measured.
- GitHub has a coverage rule of its own, but it is [not available for personal repositories](https://docs.github.com/en/code-security/how-tos/maintain-quality-code/enable-code-quality).

### Old page

The new app replaces the old joke page. Its last version, including the retro theme, is commit [`39bbb5b`](https://github.com/fbex/kochelmannwetter/tree/39bbb5b) and serves as the template for the later retro theme.

## Privacy

- The location is requested only after a click and is rounded before any request.
- The IP address and rounded coordinates are sent to Open-Meteo and Bright Sky. The footer says so.
- Bright Sky is only asked for places in Germany or when the country is unknown.
- Fonts are served by the app itself.
- No tracking, no cookies, no accounts.
