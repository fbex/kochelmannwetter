# OpenFreeMap

Vector tiles of the base map below the rain radar. Terms verified on 2026-12-27.

|              |                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key          | none, no registration                                                                                                                                 |
| Cost         | free, paid by donations                                                                                                                               |
| Limits       | [no limits](https://openfreemap.org) on map views or requests; bulk downloads are restricted                                                          |
| Credits      | OpenMapTiles and OpenStreetMap are required, OpenFreeMap is optional                                                                                  |
| Privacy      | [no cookies](https://openfreemap.org); the IP address reaches the service and its CDN, Cloudflare. The visible map section can be told from the tiles |
| Operator     | Hyperknot Software Kft., Hungary. [Logs](https://openfreemap.org/privacy/) are deleted after 7 days                                                   |
| Availability | [no guarantee](https://openfreemap.org/tos/)                                                                                                          |
| Data         | OpenStreetMap in the [OpenMapTiles schema](https://openmaptiles.org/schema/)                                                                          |

`GET https://tiles.openfreemap.org/planet` returns a TileJSON with the current address of the tiles. That address changes with every update of the data, so never store it.

## Things to know

- **The app brings its own style**, `src/lib/radar/style.ts`. The ready-made styles compete with the colours of the precipitation.
- **Labels use the font of the app.** The style has no `glyphs` address, so MapLibre draws them in the browser and loads no fonts from the service.
- **If the tiles fail**, the precipitation, the place and the timeline still show, and the app says that the map is incomplete.

## Why not another map?

- **[basemap.de](https://basemap.de/)** by the German federal mapping agency is free as well (CC BY 4.0), but it ends at the border. Rain mostly arrives from the other side of it.
- **The tiles of openstreetmap.org** are finished images, whose colours cannot be adapted to the light and dark mode.
