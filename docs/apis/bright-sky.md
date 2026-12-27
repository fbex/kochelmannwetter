# Bright Sky

Serves open data from the German weather service (DWD) as JSON. The app uses it for official alerts and, in a later stage, for the rain radar. Verified on 2026-12-27.

|                           |                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Key                       | none                                                                                                                                       |
| Cost                      | free                                                                                                                                       |
| Limits                    | none stated                                                                                                                                |
| Requests from the browser | allowed (`access-control-allow-origin: *`)                                                                                                 |
| Coverage                  | Germany, for the radar also bordering regions                                                                                              |
| Data licence              | DWD terms of use, [CC BY 4.0](https://opendata.dwd.de/climate_environment/CDC/Nutzungsbedingungen_German.pdf), the source must be credited |
| Availability              | no guarantee, run by a single person                                                                                                       |
| Docs                      | [Home page](https://brightsky.dev/), [OpenAPI](https://api.brightsky.dev/openapi.json)                                                     |

## Alerts

`GET https://api.brightsky.dev/alerts?lat=48.14&lon=11.58`

Returns all current alerts for the municipality that contains the coordinates. Shortened real response:

```json
{
	"alerts": [
		{
			"id": 3104060,
			"status": "actual",
			"onset": "2026-12-28T02:00:00+00:00",
			"expires": "2026-12-28T17:00:00+00:00",
			"category": "met",
			"severity": "moderate",
			"event_de": "STURMBÖEN",
			"headline_de": "Amtliche WARNUNG vor STURMBÖEN",
			"description_de": "…",
			"instruction_de": "…"
		}
	],
	"location": {
		"warn_cell_id": 709162001,
		"name": "München-Altstadt-Lehel",
		"district": "München",
		"state": "Bayern"
	}
}
```

### Things to know

- **Outside Germany** the API answers with status 404 and `{"detail": "Requested position is not covered by the DWD"}`. This is not a failure: the app simply shows no alerts there.
- **Any other error** is a failure. The app must then say that alerts are unavailable.
- **`severity`** ranges from `minor` through `moderate` and `severe` to `extreme`.
- **`status: "test"`** marks test alerts, which are hidden.
- **`onset`** can lie in the future. The app then shows when the alert starts.
- Times are UTC with an offset, unlike Open-Meteo.

## Radar (later stage)

`GET https://api.brightsky.dev/radar?lat=48.14&lon=11.58&distance=20000`

- Grid with 1 km resolution in 5-minute steps.
- Without a time range, a test returned 25 frames covering two hours: one hour back and one hour ahead. The forecast reaches up to two hours; set `date` and `last_date` for that.
- Values in `precipitation_5` are hundredths of a millimetre per 5 minutes, compressed by default. `format` can be `compressed`, `bytes` or `plain`.
- The grid is polar stereographic and must be reprojected for common web maps.
