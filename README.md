# Kochelmannwetter

A weather app for the browser: current weather, the next 24 hours, ten days and official alerts, below a sky that is rendered live from the forecast. A hobby project without ads, tracking or a backend.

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
| `npm run test:coverage`            | All tests, fails below 90 % line coverage                        |
| `npm run test:e2e`                 | Browser tests. Run `npx playwright install chromium` once before |

Tests use recorded responses and never call the weather services.

[CI](.github/workflows/ci.yml) runs lint, type check, unit tests, build and browser tests for every pull request and on `master`. At least 90 % of the lines have to be covered by unit and browser tests together. When a browser test fails, the run offers a `playwright-report` with traces for download.

## Documentation

See [docs](docs/README.md) for the architecture and the weather APIs.

## Data

Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), alerts by [Deutscher Wetterdienst](https://www.dwd.de/) through [Bright Sky](https://brightsky.dev/).
