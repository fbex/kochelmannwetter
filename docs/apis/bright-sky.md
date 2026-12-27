# Bright Sky

Bereitet offene Daten des Deutschen Wetterdienstes (DWD) als JSON auf. Die App nutzt es für amtliche Warnungen, im Ausbau für das Regenradar. Geprüft am 27.12.2026.

| | |
| --- | --- |
| Schlüssel | keiner |
| Kosten | kostenlos |
| Limits | keine genannt |
| Aufruf aus dem Browser | erlaubt (`access-control-allow-origin: *`) |
| Abdeckung | Deutschland, beim Radar auch angrenzende Gebiete |
| Lizenz der Daten | Nutzungsbedingungen des DWD, [CC BY 4.0](https://opendata.dwd.de/climate_environment/CDC/Nutzungsbedingungen_German.pdf), Quelle muss genannt werden |
| Verfügbarkeit | keine Garantie, von einer Einzelperson betrieben |
| Doku | [Startseite](https://brightsky.dev/), [OpenAPI](https://api.brightsky.dev/openapi.json) |

## Warnungen

`GET https://api.brightsky.dev/alerts?lat=48.14&lon=11.58`

Liefert alle aktuellen Warnungen der Gemeinde, in der die Koordinaten liegen. Gekürzte echte Antwort:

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

### Zu beachten

- **Außerhalb Deutschlands** antwortet die API mit Status 404 und `{"detail": "Requested position is not covered by the DWD"}`. Das ist kein Ausfall: Die App zeigt dort einfach keine Warnungen.
- **Andere Fehler** sind ein Ausfall. Die App muss dann sagen, dass Warnungen nicht abrufbar sind.
- **`severity`** reicht von `minor` über `moderate` und `severe` bis `extreme`.
- **`status: "test"`** sind Probewarnungen und werden ausgeblendet.
- **`onset`** kann in der Zukunft liegen. Die App zeigt dann, ab wann die Warnung gilt.
- Zeiten sind UTC mit Zusatz, anders als bei Open-Meteo.

## Radar (Ausbau)

`GET https://api.brightsky.dev/radar?lat=48.14&lon=11.58&distance=20000`

- Raster mit 1 km Auflösung in 5-Minuten-Schritten.
- Ohne Zeitangabe kamen im Test 25 Bilder über zwei Stunden: eine Stunde Rückblick und eine Stunde Vorschau. Die Vorschau reicht bis zu zwei Stunden, dafür `date` und `last_date` setzen.
- Werte in `precipitation_5` sind Hundertstel Millimeter pro 5 Minuten, standardmäßig komprimiert. `format` kann `compressed`, `bytes` oder `plain` sein.
- Das Raster ist polarstereografisch. Für übliche Webkarten muss es umgerechnet werden.
