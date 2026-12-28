# Kochelmannwetter

A weather app for the browser: current weather, the next 24 hours, ten days, air quality and pollen, official alerts and a rain radar for Germany, below a sky that is rendered live from the forecast. All favourites can be compared at the same moment, and every place has its own link. It also has a [retro look](docs/architecture.md#retro-look) at `/retro`. The app can be installed and shows the last forecast without a network. A hobby project without ads, tracking or a backend.

The user interface is German. Everything technical in this repository is English.

## Development

You need Node.js 22.19 or newer.

```sh
npm install
npm run dev
```

| Command                            | Purpose                                                          |
| ---------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                      | Development server                                               |
| `npm run build`, `npm run preview` | Production build and local preview                               |
| `npm run check`                    | Type check                                                       |
| `npm run lint`, `npm run format`   | Check and fix code style                                         |
| `npm run test:unit`                | Unit tests                                                       |
| `npm run test:coverage`            | Unit tests with coverage of the logic, at least 90 % of lines    |
| `npm run test:e2e`                 | Browser tests. Run `npx playwright install chromium` once before |

Tests use recorded responses and never call the weather services.

[CI](.github/workflows/ci.yml) runs lint, type check, unit tests, build and browser tests for every pull request and on `main`. When a browser test fails, the run offers a `playwright-report` with traces for download.

## Documentation

See [docs](docs/README.md) for the architecture and the weather APIs.

## Data

Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), air quality and pollen from the European ensemble and the global model of the [Copernicus Atmosphere Monitoring Service](https://atmosphere.copernicus.eu/), alerts and radar by [Deutscher Wetterdienst](https://www.dwd.de/) through [Bright Sky](https://brightsky.dev/). Map by [OpenFreeMap](https://openfreemap.org/), [© OpenMapTiles](https://www.openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright).

## License

The code is available under the [MIT License](LICENSE). It does not cover the weather and map data, including the recorded responses in `src/lib/weather/fixtures/`: the terms of the providers under [Data](#data) apply. If you run your own copy, note that the free access to Open-Meteo is [for non-commercial use only](https://open-meteo.com/en/terms). The fonts [Mona Sans](https://github.com/github/mona-sans) and [Comic Relief](https://github.com/loudifier/Comic-Relief) are under the SIL Open Font License.
