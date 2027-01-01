# Open-Meteo

Main source for the forecast, air quality, pollen and place search. Verified on 2026-12-27, air quality on 2026-12-28.

|                           |                                                                                                                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Key                       | none                                                                                                                                                                                                                                                         |
| Cost                      | free for non-commercial use; ads or subscriptions count as commercial                                                                                                                                                                                        |
| Limits                    | 600 per minute, 5,000 per hour, 10,000 per day, 300,000 per month, per IP address                                                                                                                                                                            |
| Requests from the browser | allowed (`access-control-allow-origin: *`)                                                                                                                                                                                                                   |
| Licence                   | CC BY 4.0, the app must link to the source                                                                                                                                                                                                                   |
| Availability              | no guarantee                                                                                                                                                                                                                                                 |
| Docs                      | [Forecast](https://open-meteo.com/en/docs), [Air quality](https://open-meteo.com/en/docs/air-quality-api), [Geocoding](https://open-meteo.com/en/docs/geocoding-api), [Terms](https://open-meteo.com/en/terms), [Pricing](https://open-meteo.com/en/pricing) |

The app asks for 72 hours, so that a saved forecast still covers the next 24 hours after two days without a network.

Requests with more than 10 weather variables or more than 2 weeks count as several calls. For example, 15 variables over 2 weeks count as 1.5.

## Forecast

`GET https://api.open-meteo.com/v1/forecast`

| Parameter                             | Value in the app      | Meaning                      |
| ------------------------------------- | --------------------- | ---------------------------- |
| `latitude`, `longitude`               | rounded coordinates   | place                        |
| `timezone`                            | `auto`                | the time zone of the place   |
| `forecast_days`                       | `10`                  | 0 to 16 are possible         |
| `current`                             | see below             | current conditions           |
| `hourly`, `forecast_hours`            | see below, `72`       | hourly values                |
| `daily`                               | see below             | daily values                 |
| `minutely_15`, `forecast_minutely_15` | `precipitation`, `12` | rain in the next three hours |

Variables:

- **current:** `temperature_2m`, `apparent_temperature`, `relative_humidity_2m`, `weather_code`, `cloud_cover`, `wind_speed_10m`, `wind_gusts_10m`, `wind_direction_10m`
- **hourly:** `temperature_2m`, `apparent_temperature`, `precipitation`, `cloud_cover`, `weather_code`, `wind_speed_10m`, `wind_gusts_10m`
- **daily:** `weather_code`, `temperature_2m_max`, `temperature_2m_min`, `precipitation_probability_max`, `sunrise`, `sunset`, `uv_index_max`

Shortened real response for Munich:

```json
{
	"utc_offset_seconds": 3600,
	"timezone": "Europe/Berlin",
	"current_units": { "temperature_2m": "°C", "wind_speed_10m": "km/h" },
	"current": {
		"time": "2026-12-27T16:15",
		"interval": 900,
		"temperature_2m": 4.5,
		"apparent_temperature": 1.8,
		"weather_code": 61
	},
	"minutely_15": {
		"time": ["2026-12-27T17:00", "2026-12-27T17:15"],
		"precipitation": [0.1, 0.4]
	},
	"daily": {
		"time": ["2026-12-27", "2026-12-28"],
		"temperature_2m_max": [5.9, 7.7],
		"sunrise": ["2026-12-27T08:03", "2026-12-28T08:03"]
	}
}
```

### Things to know

- **Times carry no time zone.** `2026-12-27T16:15` is local time at the requested place. `new Date(...)` would read it as the device's local time.
- **All times of a response use the one `utc_offset_seconds`**, even beyond a clock change. After the change they are an hour off the local time. The adapter therefore uses the offset only to read the times, and the app shows them with the name in `timezone`. Checked on 2026-12-28 with hourly values of the air quality service across 25 October 2026: that day has 24 hours instead of 25, and the summer days before it already use the winter offset.
- **Columns, not rows:** `hourly`, `daily` and `minutely_15` return one array per variable. The same index means the same point in time.
- **Precipitation is a sum of the preceding step.** The hourly value for 17:00 covers 16:00 to 17:00. The adapter converts all sums to mm/h.
- **Gusts are the maximum of the preceding hour**, so the value for 17:00 covers 16:00 to 17:00 as well.
- **15-minute values** are truly modelled only in parts of Central Europe and North America. Elsewhere they are interpolated from hourly values, so a rain notice is less precise there.
- **`weather_code`** is a WMO code. The adapter maps it to a condition.

### Errors

Errors are returned as JSON. Example of an exhausted daily limit:

```json
{ "error": true, "reason": "Daily API request limit exceeded. Please try again tomorrow." }
```

This happens quickly on cloud and CI servers, because many users share the same IP address. Never run tests against the live API.

## Air quality and pollen

`GET https://air-quality-api.open-meteo.com/v1/air-quality`

The values come from the Copernicus Atmosphere Monitoring Service (CAMS), which has to be named as the source.

| Parameter               | Value in the app       | Meaning                          |
| ----------------------- | ---------------------- | -------------------------------- |
| `latitude`, `longitude` | rounded coordinates    | place                            |
| `timezone`              | `auto`                 | the day starts at local midnight |
| `forecast_days`         | `1`                    | today only                       |
| `current`               | `european_aqi`         | European Air Quality Index       |
| `hourly`                | six `…_pollen` columns | grains/m³                        |

### Air quality

- The model covers Europe in detail and the rest of the world more coarsely, so every place has a value.
- The index is the worst of five pollutants: fine particles (PM2.5, PM10), nitrogen dioxide, ozone and sulphur dioxide.
- Levels: up to 20 good, 40 fair, 60 moderate, 80 poor, 100 very poor, above that extremely poor. The app shows the level in words, because the number means little to most people.

### Pollen

- **Kinds:** alder, birch, grass, mugwort, olive and ragweed. Hazel, ash and rye are missing.
- **Region:** Europe only. In New York, all values were `null` (2026-12-28).
- **Season:** outside the season of a kind, the values are `0`, not `null`. In 2026, Munich reached the thresholds below with alder in February and March, birch in April and May, grass from late April to August and mugwort in July and August.
- **Classes:** the service only returns amounts. The app uses the thresholds of the European Academy of Allergy and Clinical Immunology, as [published with the CAMS forecast](https://climate-adapt.eea.europa.eu/en/observatory/evidence/projections-and-tools/cams-ground-level-pollen-forecast). They apply to the mean of a day, not to single hours.

| Kind                         | Moderate from | High from |
| ---------------------------- | ------------- | --------- |
| Alder, birch, mugwort, olive | 10            | 100       |
| Grass, ragweed               | 3             | 50        |

The app only mentions pollen from "moderate" on. Otherwise it shows nothing at all, for two reasons: most of the year there is nothing to say, and "no pollen" would be wrong while hazel is in bloom or outside of Europe.

## Place search

`GET https://geocoding-api.open-meteo.com/v1/search?name=München&count=6&language=de`

- Finds place names and postal codes. The data comes from GeoNames.
- Two characters return exact matches only, three or more also match prefixes.
- Some places are only known by their short name: "Kochel am See" returns nothing, "Kochel" does. The adapter repeats an empty search without the addition.
- Many places share a name, so the result list always shows `admin1` (the federal state) and `country`.
- The `id` is the one of GeoNames. The app uses it in links to places.
- Looking up a place name from coordinates is not documented. The user's own location is therefore labelled "Mein Standort".

```json
{
	"results": [
		{
			"id": 2867714,
			"name": "München",
			"latitude": 48.13743,
			"longitude": 11.57549,
			"country_code": "DE",
			"timezone": "Europe/Berlin",
			"country": "Deutschland",
			"admin1": "Bayern"
		}
	]
}
```

### Place by id

`GET https://geocoding-api.open-meteo.com/v1/get?id=2867714&language=de`

- Returns one place with the same fields as the search, without the surrounding `results`. Checked on 2026-12-28.
- Unknown ids are answered with status 400 and `"reason": "Location ID not found."`, not with 404. Values that are no 32-bit number also get 400.
