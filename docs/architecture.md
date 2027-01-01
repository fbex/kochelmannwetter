# Architecture

This document describes how the app is built and why. If you are new here, read the overview, [Structure](#structure) and [From a visit to the forecast](#from-a-visit-to-the-forecast) first. The other sections go into one topic each. [Changing the app](#changing-the-app) lists what belongs together when you add something.

## Overview

The app consists of static files and runs entirely in the browser. Version 1 has no backend of its own.

```mermaid
flowchart LR
  subgraph Browser
    UI[User interface] <--> A[Weather adapter]
    UI <--> S[(Local storage)]
    SW[Service worker<br>copy of the app] --> UI
  end
  A <--> OM[Open-Meteo<br>forecast, air quality, place search]
  A <--> BS[Bright Sky<br>alerts, radar]
  UI --> OF[OpenFreeMap<br>base map of the radar]
```

- **User interface:** only knows the app's own data model, never an API response. All visible text is German.
- **Weather adapter:** calls the APIs and translates their responses into the app's data model. The addresses of the weather services, their field names and weather codes appear only here. The base map is no weather service, its address is in `src/lib/radar/style.ts`.
- **Local storage:** favourites, last selected place, theme and the last forecast of up to 12 places.
- **Service worker:** keeps a copy of the app's own files, so that it starts without a network. It ignores the weather services.

## Structure

| Path                        | Purpose                                                                         |
| --------------------------- | ------------------------------------------------------------------------------- |
| `src/routes/(app)/`         | The app in both looks. Connects state, sky and components                       |
| `src/routes/(legal)/`       | Impressum and privacy policy, plain documents without JavaScript                |
| `src/env.ts`                | Build variables: address of the app, operator's name, address and contact       |
| `src/lib/weather/`          | Weather adapter, data model and calculations without browser objects            |
| `src/lib/weather/fixtures/` | Recorded API responses for the tests                                            |
| `src/lib/sky/`              | Rendered sky: WebGL renderer, its shaders and the mapping from weather to scene |
| `src/lib/radar/`            | Map of the radar: MapLibre, map style, precipitation layer and colour scale     |
| `src/lib/retro/`            | The [retro look](#retro-look): page, pixel art and dithering                    |
| `src/lib/state/`            | Reactive state: places, weather, theme and access to local storage              |
| `src/service-worker/`       | Offline copy of the app. Has its own TypeScript settings, because it is no page |
| `src/lib/format/`           | German number formats, times and descriptions                                   |
| `src/lib/components/`       | Svelte components                                                               |
| `src/app.html`              | Page template. Applies the theme and connects early, before the app has loaded  |
| `src/app.css`               | Colours, sizes and base styles for both modes                                   |
| `static/`, `_headers`       | App icons, web app manifest, `robots.txt` and HTTP headers for the host         |

`src/lib/weather/index.ts` is the entry point of the adapter. To replace a weather service, write a new adapter and export it there under the same name.

The folders in `src/lib/` form layers. An arrow means "imports from":

```mermaid
flowchart TD
  P["routes/(app)"] --> C[components]
  P -.->|only /retro| RE[retro]
  RE --> C
  P --> ST[state]
  C --> ST
  C --> SK[sky]
  C --> R[radar]
  C --> F[format]
  ST --> W[weather]
  SK --> W
  R --> W
  F --> W
```

- `weather` is at the bottom and knows none of the others. This keeps the services replaceable and the logic testable without a browser.
- `sky`, `radar`, `format` and `state` do not know each other. Components and the page connect them.
- The page also imports directly from the lower layers, which the drawing leaves out.

`src/routes/(app)/+layout.svelte` is the page that this document speaks of. It only connects the parts and opens the dialogs:

| Part                                   | Task                                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `View` in `state/view.svelte.ts`       | What is shown: the place, also one from a link, its weather and the chosen moment                |
| `momentAt` in `components/moment.ts`   | Text and sky of the chosen moment                                                                |
| `format/describe.ts`                   | Texts about alerts and about missing or old data                                                 |
| `Modern.svelte`, `Retro.svelte`        | One for each look. They show what they are given and report clicks, but keep no state of the app |
| `LinkPreview.svelte`, `Credits.svelte` | Preview for messengers, and the sources at the end of the page in both looks                     |

## Data model

`src/lib/weather/types.ts` defines everything the user interface knows about the weather.

- **Fixed units:** °C, km/h and mm/h. Shares such as humidity and cloud cover range from 0 to 1.
- **Moments are Unix timestamps in milliseconds.** The forecast carries the name of the time zone of the place, and `src/lib/format/format.ts` turns a moment into local time only for display. A name such as `Europe/Berlin` instead of a fixed difference to UTC keeps times right when the clocks change within the forecast. The time zone of the device plays no role: someone in Berlin who looks up Tokyo reads Tokyo's time.
- **Fourteen conditions** such as `light-rain` replace the numeric weather codes. Texts, icons and sky are derived from them.
- **Precipitation is a rate** for the step that ends at its time, not a sum. Values with different step lengths can then be compared.

Failures are part of the model, in two forms:

| Data          | Failure                                                                                        | Reason                                                     |
| ------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Forecast      | Throws a `WeatherError` with the reason `rate-limited`, `network` or `service`                 | Without a forecast there is nothing to show                |
| Alerts, radar | Return `ok`, `not-covered` or `unavailable`. They only throw when the caller cancels a request | The page has to handle each case, and TypeScript checks it |

Air quality and pollen behave like alerts, but without `not-covered`: the index exists for every place, and pollen is a list of the kinds with a relevant amount. An empty list does not mean that there is none, see [Open-Meteo](apis/open-meteo.md#pollen).

`src/lib/weather/timeline.ts` answers what the weather is at any moment. `sampleAt` interpolates between the hours, prefers the current values close to now, and lets the 15-minute precipitation overrule an hour that is reported as dry. The temperature curve, the text and the sky all use it, so they cannot contradict each other.

## From a visit to the forecast

```mermaid
sequenceDiagram
  participant P as Page
  participant S as Local storage
  participant A as Weather adapter
  participant W as Weather services
  Note over P: Prerendered page, no weather yet
  P->>S: Theme, favourites, selected place
  P->>S: Saved forecast of the place
  S-->>P: Shown at once with its time
  par Forecast
    P->>A: fetchForecast
    A->>W: Open-Meteo
    W-->>A: Response
    A-->>P: Forecast
    P->>S: Save
  and Alerts
    P->>A: fetchAlerts
    A->>W: Bright Sky
    W-->>A: Response
    A-->>P: AlertResult
  and Air quality
    P->>A: fetchAirQuality
    A->>W: Open-Meteo
    W-->>A: Response
    A-->>P: AirQualityResult
  end
```

1. The page is built once for all visitors, so it cannot contain a place. Local storage is read after the page has started in the browser (`onMount`). Without a stored place, the page asks for one and loads nothing.
2. Forecast, alerts and air quality load independently. Slow or missing alerts or air quality never hold back the forecast.
3. Choosing another place cancels the requests of the previous one (`AbortController`). A late answer can therefore never show up under the wrong name.
4. Once per minute, and when the tab or the network comes back, the page moves "now" forward. It loads again if the last successful answer is older than 15 minutes, because Open-Meteo updates its current values that often. After a failure, this means another try every minute. Hidden tabs load nothing.
5. The open radar checks once per minute as well and loads new images after 5 minutes, the interval of the measurements.

The [overview](#overview-of-all-places) loads the other places when it is opened.

The class `Weather` in `src/lib/state/weather.svelte.ts` holds the result:

| Field        | Meaning                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| `forecast`   | What the page shows. Survives a failed update as long as it covers the next 24 hours                 |
| `saved`      | The forecast comes from an earlier visit and is not confirmed yet, so the page shows its time        |
| `alerts`     | `null` while loading, which is not the same as "no alerts"                                           |
| `airQuality` | Air quality and pollen, `null` while loading                                                         |
| `error`      | Why the last attempt failed. Together with a forecast it is a note, without one it is the whole page |
| `loading`    | A request is running                                                                                 |

### Local storage

All keys start with `kochelmannwetter:`.

| Key           | Contents                          |
| ------------- | --------------------------------- |
| `selected`    | Selected place                    |
| `favourites`  | List of places                    |
| `theme`       | `light` or `dark`, only if chosen |
| `forecasts-1` | Last forecast of up to 12 places  |

- `src/lib/state/storage.ts` is the only access from the app and never throws. Storage can be blocked, full or hold broken data, so every value is checked when it is read.
- The script in `src/app.html` runs before the app and reads `theme` and `selected` itself. When you rename these keys, change it as well.

### How Svelte is used

- **State lives in classes** with runes (`$state`, `$derived`), in files that end with `.svelte.ts`. The page creates `Theme` and `View`, which holds the places and their weather, and hands values down as props. There are no global stores, so it is always visible where a value comes from.
- **Weather data uses `$state.raw`.** It is only ever replaced as a whole. Plain `$state` would wrap every single value to notice changes that never happen.
- **What can be calculated is not stored.** The page keeps the chosen hour, and `$derived` turns it into text, sky and curve.
- **Attachments** (`{@attach …}`) connect code that draws by itself, such as the sky and the map, to an element. They create it, and the returned function removes it. Effects inside pass on new values without starting over.
- **Native elements come first:** the time slider is a range input with a drawing on top, and the dialogs are `<dialog>` elements. Keyboard, focus and screen readers then work without code of our own.

## From weather to sky

```mermaid
flowchart LR
  F[Forecast] --> S[sampleAt<br>weather at one moment]
  P[Sun position] --> C[sceneFrom<br>plain numbers]
  S --> C --> R[SkyRenderer<br>WebGL]
  S --> T[Text and curve]
```

- The slider on the temperature curve only changes the chosen moment. Text and sky follow from it.
- The sky is drawn in passes, see [Drawing the sky](#drawing-the-sky). On slow devices, the resolution goes down step by step, first that of the clouds, then that of the display. A median decides, so that a few long frames while the page loads change nothing. A paused sky is drawn at its best quality. Devices without a graphics card get a still image that follows the weather.
- Clouds are drawn 30 times per second, rain and snow at most 60 times. Clouds drift too slowly to show a difference, and displays with 120 Hz would otherwise cost battery for nothing.
- The shaders compile in the background, so that text and controls do not wait for them. Until the first image is drawn, and whenever the browser takes the graphics context away, the CSS gradient is visible.
- The lens pass darkens the sky behind the text. Text over the sky needs a contrast of 4.5:1, large text and icons 3:1. The hardest case is a partly cloudy sky at noon in light mode.
- It stops when the sky is out of view, the tab is hidden or the user pauses it. With reduced motion enabled in the system, it starts paused.
- Without WebGL 2, a gradient replaces the sky and everything else keeps working.
- The sun position is calculated in the app, because sunrise and sunset times have no meaning during polar day and polar night.

## Overview of all places

The overview shows the favourites and the selected place at the same moment. Each place is a strip of sky that ends in its temperature curve, and below the curve the sky of the next place begins. It is offered from two places on. Phones have no room for the tabs then, so the button with the name of the place takes their position.

- One slider moves all places. Its axis shows the time of the device, because the places can lie in different time zones. Where the time differs, the strip names its own.
- Opening a place keeps the chosen moment. The strip grows into the full view with a [view transition](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API). Browsers without it, and people who prefer reduced motion, get the new view at once.
- `src/lib/state/overview-weather.svelte.ts` loads forecast and alerts for each place separately, so one failure does not affect the others. Air quality is left out, because the strips do not show it.
- The view of one place and the overview hand their weather to each other. Nothing is loaded twice within 15 minutes.
- A place without a forecast has no drawn sky and a straight horizon, because any sky would look like its weather. Old forecasts show their time, and missing alerts are mentioned below the strips.
- With more places than fit, the strips scroll and the slider stays at the bottom.

## Retro look

`/retro` shows the app as a homepage of the nineties, after the [old page](#old-page). It is a second look for the same app, not a second app: the page keeps the state, the addresses, the dialogs and all texts about failures, and `src/lib/retro/Retro.svelte` only shows them differently. Its counterpart is `src/lib/components/Modern.svelte`.

- **The address decides**, so the look can be shared, also with a place: `/retro#stuttgart-2825297`. Nothing is stored, and the start page always has the usual look. `(app)/+layout.svelte` draws the app for both addresses, so changing the look keeps the place and the moment. The pages below it are empty.
- **Only `/retro` loads the code.** Its `+page.ts` imports `src/lib/retro/` and hands it to the layout. A dynamic import would hide the code from the page, and with it from the offline copy. Visitors of the usual look load neither its code nor its font. The offline copy contains both looks.
- **The sky is the real one.** `SkyRenderer` draws it in large pixels (`Coarse`) twelve times per second. `dither.ts` then reduces it to the 216 colours that every browser of that time could show. Rain, snow, ground and frog are drawn on the same grid. The strips of the overview get the same treatment.
- **The frog is the knob of the time slider.** Its clothes and what it does follow from the weather, see `mood.ts`: in a thunderstorm it hides its eyes at every lightning, which the renderer reports through `Coarse.onstrike`. Gusts from 65 km/h, where the German weather service warns of "Sturmböen", turn its umbrella inside out. From 30 °C it sits in a paddling pool. While the page is paused there is no lightning, so the frog keeps its eyes covered.
- **Everything is drawn anew**, as code in `sprites.ts` and as two small patterns. The images of the old page show logos and people that belong to others.
- **Colours** of the usual look are redefined on the root element as long as the retro look is on the page. Dialogs, overview and radar follow without rules of their own.
- **Motion:** the name blinks four times and then keeps still. The pause button stops everything else, and with reduced motion nothing moves by itself.

A new feature has to appear in both looks. Texts belong into the page, not into one of the looks.

## Rain radar

```mermaid
flowchart LR
  B[Bright Sky<br>polar stereographic] --> A[fetchRadar<br>Web Mercator]
  A --> L[Precipitation layer<br>WebGL]
  A --> T[Precipitation at the place<br>text and timeline]
  O[OpenFreeMap] --> M[MapLibre] --> L
```

- The radar is offered for places in Germany. For the location of the device, whose country is unknown, the answer to the alerts decides. If the alerts fail, the radar is offered as well, because the place may be covered.
- MapLibre, the map and the radar images load when the radar is opened. MapLibre is by far the largest part of the app, about 400 kB compressed.
- The graphics card colours the images, smooths the 1 km squares and blends between two images. The map stays sharp at every zoom level, and playing costs next to nothing.
- The precipitation at the place forms the horizon of the map, as the temperature curve does for the sky. Map, timeline and legend share one colour scale, `src/lib/radar/scale.ts`.
- `src/lib/radar/map.ts` is the entry point to everything that needs MapLibre. Always import it dynamically.

## Fast start

- The styles are part of the page (`inlineStyleThreshold`), which saves a round trip before the first paint.
- If a place is stored, a script in `src/app.html` connects to the forecast service while the app is still loading. `src/hooks.server.ts` inserts the address during the build, so that it stays in the adapter.
- The font is not preloaded on purpose. It competes with the code on slow connections, and in a measurement on 2026-12-27 the weather appeared about 0.3 seconds later with it.

## Drawing the sky

The sky has to look sharp on displays with a high pixel density, up to 5K, without wasting battery.

| Pass         | Size                           | Task                                                                                 |
| ------------ | ------------------------------ | ------------------------------------------------------------------------------------ |
| `noise`      | 96³, once                      | Fills a 3D texture with cloud shapes                                                 |
| `atmosphere` | 192 pixels wide                | Calculates how air scatters sunlight. Runs only when the sun moves                   |
| `clouds`     | A third of the next pass       | Marches through the cloud layer with light and shadow                                |
| `lightning`  | Half of `accumulate`           | Calculates how a lightning lights the clouds from inside. Runs once per lightning    |
| `accumulate` | Display, at most 7 megapixels  | Collects the clouds of the last frames into a sharp image                            |
| `lens`       | Display, at most 15 megapixels | Draws sun, moon, stars, rain, snow and grading at the full resolution of the display |

- Clouds are the expensive part. Each frame calculates only a ninth of their pixels. The accumulate pass moves the earlier ones along with the wind, so nothing smears.
- While the weather changes, for example when someone drags the time slider, earlier pixels no longer fit. Until it settles, each frame is enlarged smoothly and blended as a whole. The clouds are softer for that moment, but show no coarse pixels. A paused sky has only one frame to show at first, so thin clouds can look slightly grainy there.
- The sun is added after the sky behind the text has been darkened. Its glare fades out from the edge of the disc, because a hard edge between extreme brightness and the sky cannot be drawn smoothly.
- Brightness beyond white has to survive until the last pass, so the textures use 16-bit floats. Browsers that cannot draw into them show the CSS gradient.
- On displays with a wide colour range (P3), the canvas uses it.
- The moon shows its true phase. Its position, and that of the sun from left to right, are chosen for the picture.
- `common.glsl` is put in front of every shader that looks at the sky. Camera, sun and air are the same in all passes.

### Several skies at once

The strips of the overview are drawn by the same shaders.

- Browsers allow only a few graphics contexts per page. `SkyGraphics` in `src/lib/sky/graphics.ts` holds the context, the shaders and the noise. The large sky has its own, all strips share a second one. Each strip then copies its picture into its own canvas.
- Together, the strips have about as many pixels as one full sky, and the large sky stands still behind them. Strips that are scrolled out of view are not drawn. The frame rate has not been measured on real devices yet (2026-12-28).
- A strip is a window into the full sky, not a squeezed picture of it. The window follows the sun and the moon, so that they stay in view.
- Clouds, stars and the position of the moon differ from strip to strip. Otherwise, five clear nights would be the same picture five times.
- There is no lightning in the strips. Several thunderstorms at once would flash too often for people with photosensitive epilepsy.

### Thunderstorms

- In a thunderstorm the clouds are darker and more rugged, and a dark deck behind them hides sun and moon. A paused sky therefore looks like a thunderstorm as well, although it shows no lightning.
- Lightning happens inside the clouds. Its light is calculated once, in the moment it strikes. After that, the lens pass only changes the brightness. The accumulated clouds know nothing about it, because they need several frames to follow a change and would smear a flash.
- Bright flashes can cause seizures. [WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold) allows three per second. `src/lib/sky/lightning.ts` never shows more than two in four seconds, and a test checks that. With reduced motion, the sky starts paused, so there is no lightning.
- There is no rainbow on purpose. It appears opposite the sun, but the camera always looks towards the sun. There is no aurora either, because the weather services do not report it and the sky must not show anything made up.

### Beyond the upper edge

Safari shows the page behind its transparent status bar and toolbar. At the top of the page there is nothing to show yet, so it fills the area with the background colour of the body. Only a colour works: WebKit [leaves out images and gradients](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/LocalFrameView.cpp) (`documentBackgroundColor`), and Safari 26 and later ignore `theme-color`. The page cannot draw there itself.

- The renderer reads the average colour of the top row of the sky and hands it to the page as `--sky-edge`, about once per second and more often while the weather changes. Without WebGL, and on the legal pages, it is the first colour of the CSS gradient.
- The body has this colour until the horizon has left the page. Safari on macOS tints its toolbar with it while the sky lies behind, and on iOS a fast scroll back to the top would otherwise show the old colour for a moment. A scroll-driven animation then switches to the usual background. The distance is `--horizon` in `src/app.css`. A named view timeline on the element with the sky would fit better, but it had no effect in Safari on macOS and iOS (2026-12-28), although it works in WebKitGTK 2.52 and Chromium.
- The same colour shows below the end of the page. Phones therefore switch there as well, because short pages end before the horizon has left. On macOS the toolbar matters more, so overscrolling a page that ends early shows the colour of the sky for a moment.
- Browsers without such animations always use the usual background.
- A short gradient in the same colour covers the upper edge of the sky, so that clouds do not end in a visible line.
- `.page` paints the background of the page itself on top of the body.
- The radar covers the whole page. While it is open, the body has the usual background, which is also that of the radar.

### Behind the toolbar

Safari on iOS 26 and later also shows the page behind the floating toolbar at the bottom, outside of `100svh`.

- `--behind-toolbar` in `src/app.css` is the height of that part. Without a forecast, the sky fills it. With one, the hours of the temperature curve stay above the toolbar, the ground continues behind it, and the ten days begin below the screen.
- `100lvh` is not enough, because it ends at the upper edge of the collapsed toolbar. On an iPhone 17 Pro, 58 px remain ([measurements](https://www.webmobilefirst.com/blog/ios-safari-floating-address-bar/)). No CSS unit covers them, so iOS gets a fixed addition of 64 px. A little too much does no harm.
- Where the toolbar never changes its size, as on desktops and in the installed app, the value is zero.

## Adapter rules

1. It uses `fetch` only and no browser objects such as `window` or `localStorage`, so that it can later run on a server unchanged.
2. Units, time zones and weather codes are converted here, not in the user interface.
3. If Bright Sky fails, the forecast stays usable. The user interface then says that alerts are currently unavailable. A failure must never look like "no alerts".
4. The same goes for the radar: missing or old images must never look like dry weather.
5. Air quality and pollen come from a separate request, so that the forecast neither waits for them nor fails with them.
6. Tests run against recorded responses, not against the live APIs.

## Links to places

The address names the place on the screen, for example `/#stuttgart-2825297`. It can be shared, stored as a bookmark and reloaded.

- Only the number counts. It is the id of the place from the search, which is the one of [GeoNames](https://www.geonames.org/) and therefore not tied to Open-Meteo. The name is there for people, and the app corrects it. `src/lib/format/place-link.ts` writes and reads this part of the address.
- The place comes from the device if it is stored there, otherwise from [Open-Meteo](apis/open-meteo.md#place-by-id). Known places therefore also open without a network.
- A place opened by a link does not become the chosen place, only its forecast is saved. The next visit without a link shows the user's own place again, and it keeps its tab in the meantime.
- "Mein Standort" has no id. While it is selected, the address contains nothing behind `#` and there is no button to share it. Rounded coordinates would still tell others where somebody lives.
- A link that leads nowhere says so. It never shows the user's own place instead, because that would look like the linked one.
- The app replaces the current entry in the history instead of adding one, so that "back" leaves the app and does not walk through every tab.
- The button opens the share menu of the system. Browsers without one copy the link.
- The start page must not name a canonical address (`rel="canonical"`, `og:url`). Browsers and messengers would share that one, and the place would be lost.

## Offline use

| Situation                              | What the app does                                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Start with a saved forecast            | Shows it at once with its time ("Stand 16:45 Uhr") and loads the current one                                         |
| No network                             | Keeps the saved forecast and its time and says that there is no connection                                           |
| Saved forecast older than about 2 days | Shows the error message, because the forecast no longer covers the next 24 hours                                     |
| Alerts                                 | Are never saved. Until the service answers, the app says that they are being loaded, later that they are unavailable |
| Air quality and pollen                 | Are never saved. Without an answer, the app says that they are unavailable                                           |
| Network is back                        | Loads immediately                                                                                                    |

- The forecast is saved in the app's own data model, not as an API response in the service worker. This way its age is known, and the service worker does not need to know the weather services.
- Forecasts are saved under the id of their place, without coordinates. The forecast for "Mein Standort" is deleted as soon as another place or a new position is chosen.
- When the `Forecast` type changes, raise the number in the key in `src/lib/state/forecasts.ts`. Otherwise the app would misread old data.
- The service worker stores only the app in both looks (`/` and `/retro`) and the files that these pages name. The map of the radar is not among them: it is larger than the rest of the app and useless without a network.
- The radar needs a network and says so. It tries again as soon as the network is back.
- All other pages always come from the network, because the host can put a bot check in front of them.
- Requests to the weather services end after 10 seconds, those for the much larger radar images after 30. A weak connection then counts as none.

### How a new version arrives

1. The app itself always comes from the network first. The copy is only used if there is no answer within 4 seconds, so a visit after a deployment shows the new version.
2. Every start looks for a new service worker. It downloads the new copy, takes over open pages immediately and deletes the old one. On the first visit, taking over makes the retro look available without a network, because the start page has not loaded it.
3. An installed app can stay open for days. SvelteKit looks for a new version when the app comes to the front, and the app reloads as soon as it is in the background again.

The service worker only runs in a production build, so use `npm run build` and `npm run preview` to try it.

The app icons in `static/icons/` are rendered from `src/lib/assets/app-icon.svg`: 192 and 512 pixels with round corners, and full-bleed for Android (maskable, 512) and iOS (180).

## Link preview

Messengers and social networks show a preview of a shared link. They read the delivered HTML and run no scripts, so the tags are part of the prerendered pages.

- `static/link-preview.jpg` was rendered with the app's own sky and shows a temperature curve without numbers, because it could never be up to date.
- The image and the title contain neither text nor the name of the app, as [Apple recommends](https://developer.apple.com/documentation/technotes/tn3156-create-rich-previews-for-messages). The apps show the domain next to it. Sun and curve stay visible when an app crops the image to a square.
- [WhatsApp](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/) wants images below 600 kB and descriptions of about 80 characters.
- Services keep a copy of the image for a long time. Give a new image a new name.
- The image is in `static/`, not in `src/lib/assets/`. The service worker would otherwise store it on every device, because the start page names it.
- The image needs a full address, which the build reads from [`SITE_ORIGIN`](deployment.md#address-for-link-previews). Without it, links are shown without an image.
- `og:url` and a canonical link are missing on purpose. Safari and some services would share that address instead of the open one, and a link to a place would lose its place. WhatsApp's documentation lists `og:url` as required, so check the preview there after changes.
- `/retro` has its own title and image, `static/link-preview-retro.jpg`, because it is meant to be sent to others.
- The legal pages have no preview, because the [bot check](deployment.md#bot-check) stops the services anyway.

## Changing the app

| Change                     | What belongs to it                                                                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Show another weather value | Request and translate it in the adapter, add it to `types.ts` and the recorded responses, raise the number of the key in `forecasts.ts`, update the document of the API |
| Replace a weather service  | New adapter with the same functions, exported in `src/lib/weather/index.ts`. Update the credits in the footer, the privacy policy and `docs/apis/`                      |
| Use another service        | The same, and decide what the app says when the service fails                                                                                                           |
| Show something in the sky  | Add a plain number to `Scene`, derive it from the weather in `sceneFrom` with a test, pass it to a shader in `renderer.ts`. The renderer eases all numbers on its own   |
| Store something            | Use `storage.ts` with a check of the stored value, and mention it in the privacy policy                                                                                 |
| Add a page                 | It is prerendered like all others. It works offline only if the service worker stores it, see [Offline use](#offline-use)                                               |

## Tests

| Kind          | Files                        | Covers                                                                                                        |
| ------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Unit tests    | `*.spec.ts` next to the code | Logic without a browser: adapter, formats, colour scales, the shown place and the mapping from weather to sky |
| Browser tests | `src/routes/*.e2e.ts`        | What a user can do, in the production build: main page, overview, radar, retro look, offline use              |

- Nothing calls the live services. Unit tests pass the recorded responses to the adapter through its `fetch` option. Browser tests intercept the requests (`src/routes/e2e-helpers.ts`) and set the clock to the time of the recording.
- The offline tests are the only ones that allow the service worker. In the others, it would answer from its copy and fill it on every page load.
- Failures get tests of their own, for example missing alerts, an exhausted limit or a map without tiles.
- How the sky looks is not tested automatically. Look at it in both modes and at both sizes.

[Coverage only for the logic](#coverage-only-for-the-logic) and [Browser tests with reduced motion](#browser-tests-with-reduced-motion) explain two decisions behind this.

## Known limits

- **Days around a clock change:** Open-Meteo keeps one time difference for the whole forecast. After a clock change within the forecast, its days start an hour early or late, which can slightly shift highs and lows. All times are right.
- **Alerts and radar** exist for Germany only.
- **Pollen** exists for Europe only and lacks hazel, ash and rye.
- **The own location has no place name**, because no service in use offers one for coordinates.
- **All services are free and give no guarantee.** Each can fail on its own, and the rest of the app keeps working. Only without the forecast there is nothing left but the last saved one.

## Decisions

### Own service worker instead of a plugin

SvelteKit builds and registers `src/service-worker/` and provides the list of files. What is left is short, and a plugin such as Vite PWA would add a dependency for it.

### No backend in version 1

- Neither API needs a key, and both allow requests from the browser.
- Open-Meteo counts requests per IP address. On shared servers, other apps use up the same limit ([discussion](https://github.com/open-meteo/open-meteo/discussions/853)). A test from a cloud environment on 2026-12-27 failed for exactly this reason, while the same request from a private connection succeeded.
- The adapter is what makes the API replaceable, not a server.

Reconsider this as soon as an API requires a secret key or a proxy, push alerts are added, or visitors' IP addresses should no longer reach the weather services.

### Places behind `#` instead of a path

- The host never learns which place somebody looks at.
- The app has a fixed number of pages. Paths such as `/ort/stuttgart` would need a rule at the host and in the service worker.
- The price: messengers see the same page for every link, so all links have the same preview. A preview per place needs a server. Links that are already in use would keep working next to it.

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

- Vitest requires 90 % line coverage for the weather adapter, the formats, the mapping from weather to sky, the colour scale of the radar, the chosen moment and the class `View`. This code needs no browser and is cheap to test.
- Components, the rest of the state and the renderer have no minimum. The browser tests cover them by what a user can do. Merging both kinds of coverage would need code of our own and says little about the quality of the tests.

### Browser tests with reduced motion

CI has no graphics card, so the moving sky took up the whole processor and tests ran into their time limit. They now run with reduced motion, which draws the sky only when something changes. One test covers the moving sky.

### Old page

The new app replaces the old joke page. Its last version, including the retro theme, is commit [`39bbb5b`](https://github.com/fbex/kochelmannwetter/tree/39bbb5b) and served as the template for the [retro look](#retro-look).

## Privacy

- The location is requested only after a click and is rounded before any request.
- Without a stored place or a link to a place, the app does not connect to any weather service on its own.
- The address names the place only behind `#`, which browsers never send to the host. The location of the device never appears there, see [Links to places](#links-to-places).
- The IP address and rounded coordinates are sent to Open-Meteo and Bright Sky. The footer says so.
- Opening the radar also sends the IP address to OpenFreeMap. The requested tiles reveal the visible map section. The radar says so.
- Bright Sky is only asked for places in Germany or when the country is unknown.
- Fonts are served by the app itself.
- Saved forecasts stay on the device and contain no coordinates.
- No tracking, no accounts. The only cookie comes from Cloudflare's [bot check](deployment.md#bot-check) in front of the legal pages.

The page `/datenschutz` tells users the same in German. It describes what the code does, so change it in the same pull request whenever the app stores or sends something new, uses another service or moves to another host. What it says about the services comes from their own policies, read on 2026-12-27: [Cloudflare](https://www.cloudflare.com/privacypolicy/), [Open-Meteo](https://open-meteo.com/en/terms), [Bright Sky](https://brightsky.dev/privacy/), [OpenFreeMap](https://openfreemap.org/privacy/).

The operator's name, address and contact are [build variables](deployment.md#operator-details) and never part of the repository. If one is missing, the page says so instead of looking complete.
