# Bright Sky

Serves open data from the German weather service (DWD) as JSON. The app uses it for official alerts and for the rain radar. Verified on 2026-12-27.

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

## Radar

`GET https://api.brightsky.dev/radar?lat=52.62&lon=10.08&distance=250000&date=2026-12-27T21:10:00Z&last_date=2026-12-28T00:13:00Z`

| Parameter           | Value in the app          | Meaning                                                           |
| ------------------- | ------------------------- | ----------------------------------------------------------------- |
| `lat`, `lon`        | rounded coordinates       | place                                                             |
| `distance`          | `250000`                  | metres to each side of the place, cut off at the edge of the grid |
| `date`, `last_date` | one hour back, two ahead  | without them, the response ends one hour ahead                    |
| `format`            | left out, so `compressed` | `bytes` and `plain` are larger and slower                         |

Shortened real response:

```json
{
	"radar": [
		{
			"timestamp": "2026-12-28T00:05:00+00:00",
			"source": "RADARCOMP::RV::2026-12-27T22:05:00+00:00",
			"precipitation_5": "eF7l3AtXG8eyxfEy…"
		}
	],
	"geometry": {
		"type": "Polygon",
		"coordinates": [
			[9.15, 53.14],
			[9.21, 52.06]
		]
	},
	"bbox": [504, 446, 624, 566],
	"latlon_position": { "x": 60.1, "y": 59.8 }
}
```

### Things to know

- **Steps of 5 minutes** with squares of 1 km. The latest measurement is about 5 to 10 minutes old, the forecast reaches two hours beyond it.
- **`source`** ends with the time of the measurement. A later `timestamp` means that the image is a forecast.
- **`precipitation_5`** is base64, then zlib, then unsigned 16-bit integers row by row from the north-west. One unit is 0.01 mm per 5 minutes, which is 0.12 mm/h. The browser unpacks it with `DecompressionStream`, no library is needed.
- **The value 1** covers large areas around rain, often without any rain on the ground. The app shows precipitation from 0.2 mm/h.
- **No data looks like no rain.** Areas out of reach of the radars are `0`, and nothing in the response marks them. The app therefore names the coverage next to the map, veils everything beyond the requested area and says so when the last measurement is older than 20 minutes.
- **Rain and snow look the same**, so the app speaks of precipitation ("Niederschlag").
- **The grid is polar stereographic** and must be reprojected for web maps. The adapter converts it to Web Mercator, so that the rest of the app never sees the original projection. The tests compare the formulas with the documented corners.
- **`latlon_position`** counts from the centre of the first pixel of the response. `geometry` holds the corners in the order north-west, south-west, south-east, north-east.
- **Outside of the grid** the API answers with status 400 and `lat/lon lies outside the radar data range`.
- **Size:** roughly 0.1 to 0.8 MB for one request, depending on the weather. That is why the radar only loads when it is opened. Images older than six hours are gone.
