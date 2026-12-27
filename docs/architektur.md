# Architektur

> **Stand: geplant.** Die neue App ist noch nicht gebaut. Dieses Dokument hält die Entscheidungen vom 27.12.2026 fest, wächst beim Bauen mit und wird zum Abschluss von Version 1 vervollständigt.

## Überblick

Die App besteht aus statischen Dateien und läuft vollständig im Browser. Ein eigenes Backend gibt es in Version 1 nicht.

```mermaid
flowchart LR
  subgraph Browser
    UI[Oberfläche] <--> A[Wetter-Adapter]
    UI <--> S[(Lokaler Speicher)]
  end
  A <--> OM[Open-Meteo<br>Vorhersage, Ortssuche]
  A <--> BS[Bright Sky<br>Warnungen, später Radar]
```

- **Oberfläche:** kennt nur das eigene Datenformat der App, nie die Antwort einer API.
- **Wetter-Adapter:** fragt die APIs ab und übersetzt sie in das eigene Format. Nur hier stehen API-Adressen, Feldnamen und Wettercodes.
- **Lokaler Speicher:** Favoriten, letzter Ort und Theme.

## Regeln für den Adapter

1. Er benutzt nur `fetch` und keine Browser-Objekte wie `window` oder `localStorage`. So kann er später unverändert auf einem Server laufen.
2. Einheiten, Zeitzonen und Wettercodes werden hier umgerechnet, nicht in der Oberfläche.
3. Fällt Bright Sky aus, bleibt die Vorhersage nutzbar. Die Oberfläche zeigt dann, dass Warnungen gerade nicht abrufbar sind. Ein Ausfall darf nie wie „keine Warnung“ aussehen.
4. Tests laufen gegen gespeicherte Antworten, nicht gegen die echten APIs.

## Entscheidungen

### Kein Backend in Version 1

- Beide APIs brauchen keinen Schlüssel und erlauben Abfragen aus dem Browser.
- Open-Meteo zählt Abrufe pro IP-Adresse. Auf geteilten Servern verbrauchen fremde Apps das Limit mit ([Diskussion](https://github.com/open-meteo/open-meteo/discussions/853)). Ein Test aus einer Cloud-Umgebung am 27.12.2026 scheiterte genau daran, derselbe Abruf von einem privaten Anschluss gelang.
- Austauschbar wird die API durch den Adapter, nicht durch einen Server.

Neu bewerten, sobald eine API einen geheimen Schlüssel oder einen Proxy verlangt, Push-Warnungen kommen oder IP-Adressen der Besucher nicht mehr an die Wetterdienste gehen sollen.

### SvelteKit statt nur Svelte mit Vite

- Das Svelte-Team [empfiehlt SvelteKit](https://svelte.dev/docs/svelte/getting-started) für neue Projekte. Vite steckt darin.
- Ein späterer Umstieg würde Projektstruktur und Routing ändern.
- Seiten werden möglichst vorab gerendert, denn eine reine Single-Page-App zeigt [Inhalte später an](https://svelte.dev/docs/kit/single-page-apps).

### Cloudflare Workers als Hosting

- Statische Dateien sind [kostenlos und unbegrenzt](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations).
- Der [Cloudflare-Adapter](https://svelte.dev/docs/kit/adapter-cloudflare) liefert mit `worker: false` nur statische Dateien aus. Fällt diese Option weg, sind Serverfunktionen im selben Projekt möglich.

### Weitere Werkzeuge

| Zweck | Werkzeug |
| --- | --- |
| Sprache | TypeScript |
| Unit- und Komponententests | Vitest |
| Tests im Browser | Playwright |
| Gestaltung | CSS-Variablen, je Theme ein Satz Werte |
| Diagramme | eigenes SVG, keine Bibliothek |

## Datenschutz

- Der Standort wird nur nach einem Klick abgefragt und vor dem Abruf gerundet.
- IP-Adresse und gerundete Koordinaten gehen an Open-Meteo und Bright Sky. Das gehört in den Datenschutzhinweis.
- Kein Tracking, keine Cookies, keine Konten.
