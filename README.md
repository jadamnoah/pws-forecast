# PWS Forecast

Chrome extension (Manifest V3) that shows live readings from a Weather Underground personal weather station, plus a local hourly and 7-day forecast and active weather alerts.

The popup is a wide layout (760px by default) so current conditions sit with an expanded **Next 24 hours** grid and a **7-day forecast**. The toolbar badge shows the latest temperature.

## What it loads

- **Station readings** come from Weather Underground. The extension ships with station `KCTGUILF56` (Noah Weather Station in Guilford, CT) selected. It tries the public station page first. If that page does not include readings, add a free PWS API key in Options and it calls `api.weather.com` directly.
- **Forecast and alerts** use the National Weather Service (`api.weather.gov`) for the station’s coordinates: the next 24 hours, a 7-day outlook, and active alerts. Alerts expand in the popup for the full text.
- **Open-Meteo** is the fallback when NWS has no forecast for that point (hourly and daily only; alerts stay with NWS).
- Readings refresh in the background (every 3 minutes by default) and again when Chrome becomes active after idle.

Forecast coordinates follow the station unless you set a different forecast location in Options. Station readings always come from the selected PWS.

## Install (Load unpacked)

1. Clone this repository.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose this folder — the one that contains `manifest.json`.
5. Pin **PWS Forecast** and click the toolbar icon.

After you change files, use the reload button on the extension’s card in `chrome://extensions`.

## Use another station

1. Open **Options**: click the settings control in the popup, or right-click the toolbar icon and choose **Options**.
2. Type a Weather Underground PWS ID (letters and digits, such as `KCTGUILF56`) and click **Add station**.
3. Select that station. The toolbar badge and popup follow the selected station. You can rename a station or remove it on the same page. The station ID links to its Weather Underground dashboard.

Other Options:

- **API key** — optional. Leave it empty to use the public station page. If Weather Underground will not share readings that way, paste a free key from [wunderground.com/member/api-keys](https://www.wunderground.com/member/api-keys).
- **Units** — Fahrenheit (mph, inHg, inches) or Celsius (km/h, hPa, millimeters).
- **Theme** — match the system, light, or dark.
- **Refresh** — 1 to 60 minutes.
- **Popup width** — 340 to 760 pixels. The default 760px is the expanded 24-hour grid.
- **Toolbar badge** — optionally show a decimal when it fits.
- **Forecast location** — use the station latitude and longitude, or search for another place (city name or US ZIP).

## Layout

| Path | Role |
| --- | --- |
| `manifest.json` | Manifest V3: popup, options page, service worker, permissions |
| `background/service-worker.js` | Refresh alarm, storage, toolbar badge |
| `popup/` | Current conditions, alerts, 24-hour grid, 7-day forecast |
| `options/` | Stations and preferences |
| `lib/` | Weather Underground, NWS, and Open-Meteo clients |
| `icons/` | Toolbar and store icons |
| `styles/fonts/` | Fraunces and Source Sans 3 (SIL Open Font License; see `styles/fonts/OFL.txt`) |

Permissions are `storage`, `alarms`, and `idle`, plus host access to Weather Underground, `api.weather.com`, `api.weather.gov`, Open-Meteo (forecast and place search), and Zippopotam (US ZIP lookup for a custom forecast location).
