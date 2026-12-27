# Open-Meteo

Hauptquelle für Vorhersage und Ortssuche. Geprüft am 27.12.2026.

| | |
| --- | --- |
| Schlüssel | keiner |
| Kosten | kostenlos für nichtkommerzielle Nutzung, Werbung oder Abos gelten als kommerziell |
| Limits | 600 pro Minute, 5.000 pro Stunde, 10.000 pro Tag, 300.000 pro Monat, je IP-Adresse |
| Aufruf aus dem Browser | erlaubt (`access-control-allow-origin: *`) |
| Lizenz | CC BY 4.0, Quelle muss in der App verlinkt sein |
| Verfügbarkeit | keine Garantie |
| Doku | [Vorhersage](https://open-meteo.com/en/docs), [Ortssuche](https://open-meteo.com/en/docs/geocoding-api), [Bedingungen](https://open-meteo.com/en/terms), [Preise](https://open-meteo.com/en/pricing) |

Abfragen mit mehr als 10 Wettervariablen oder mehr als 2 Wochen zählen als mehrere Abrufe, 15 Variablen über 2 Wochen etwa als 1,5.

## Vorhersage

`GET https://api.open-meteo.com/v1/forecast`

| Parameter | Wert in der App | Bedeutung |
| --- | --- | --- |
| `latitude`, `longitude` | gerundete Koordinaten | Ort |
| `timezone` | `auto` | Zeiten in der Ortszeit |
| `forecast_days` | `10` | möglich sind 0 bis 16 |
| `current` | siehe unten | aktueller Stand |
| `hourly`, `forecast_hours` | siehe unten, `48` | Stundenverlauf |
| `daily` | siehe unten | Tageswerte |
| `minutely_15`, `forecast_minutely_15` | `precipitation`, `12` | Regen der nächsten drei Stunden |

Geplante Variablen:

- **current:** `temperature_2m`, `apparent_temperature`, `relative_humidity_2m`, `is_day`, `weather_code`, `wind_speed_10m`, `wind_gusts_10m`, `wind_direction_10m`
- **hourly:** `temperature_2m`, `precipitation_probability`, `precipitation`, `weather_code`, `is_day`
- **daily:** `weather_code`, `temperature_2m_max`, `temperature_2m_min`, `precipitation_sum`, `precipitation_probability_max`, `sunrise`, `sunset`, `uv_index_max`

Gekürzte echte Antwort für München:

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

### Zu beachten

- **Zeiten haben keinen Zeitzonenzusatz.** `2026-12-27T16:15` ist Ortszeit am gesuchten Ort. `new Date(...)` würde sie als Zeit des Geräts deuten.
- **Spalten statt Zeilen:** `hourly`, `daily` und `minutely_15` liefern je Variable ein Array. Gleicher Index heißt gleicher Zeitpunkt.
- **15-Minuten-Werte** sind nur in Teilen Mitteleuropas und Nordamerikas echt modelliert. Anderswo sind sie aus Stundenwerten interpoliert, ein Regenhinweis ist dort ungenauer.
- **`weather_code`** ist ein WMO-Code. Die Zuordnung zu Text und Symbol steht im Adapter.

### Fehler

Fehler kommen als JSON. Beispiel für ein verbrauchtes Tageslimit:

```json
{ "error": true, "reason": "Daily API request limit exceeded. Please try again tomorrow." }
```

Das tritt auf Cloud- und CI-Servern schnell auf, weil sich viele Nutzer dieselbe IP-Adresse teilen. Tests deshalb nie gegen die echte API laufen lassen.

## Ortssuche

`GET https://geocoding-api.open-meteo.com/v1/search?name=München&count=5&language=de`

- Findet Ortsnamen und Postleitzahlen, Datenquelle ist GeoNames.
- Ab 2 Zeichen genaue Treffer, ab 3 Zeichen auch Wortanfänge.
- Gleichnamige Orte sind häufig. `admin1` (Bundesland) und `country` gehören deshalb immer in die Trefferliste.
- Eine Suche von Koordinaten zu Ortsnamen ist nicht dokumentiert. Der eigene Standort heißt darum „Mein Standort“.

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
