# Architecture

> **Status: planned.** The new app has not been built yet. This document records the decisions made on 2026-12-27, grows along with the implementation and is completed when version 1 is finished.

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
- Pages are prerendered where possible, because a pure single-page app [shows content later](https://svelte.dev/docs/kit/single-page-apps).

### Cloudflare Workers for hosting

- Static files are [free and unlimited](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations).
- With `worker: false`, the [Cloudflare adapter](https://svelte.dev/docs/kit/adapter-cloudflare) deploys static files only. Without that option, server functions become possible in the same project.

### Other tools

| Purpose | Tool |
| --- | --- |
| Language | TypeScript |
| Unit and component tests | Vitest |
| Browser tests | Playwright |
| Styling | CSS custom properties, one set of values per theme |
| Charts | Own SVG, no library |

## Privacy

- The location is requested only after a click and is rounded before any request.
- The IP address and rounded coordinates are sent to Open-Meteo and Bright Sky. The privacy notice must say so.
- No tracking, no cookies, no accounts.
