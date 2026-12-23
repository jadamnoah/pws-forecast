export const API_KEYS_URL = "https://www.wunderground.com/member/api-keys";
export const DEFAULT_STATION_ID = "KCTGUILF56";

/** Public Guilford, CT station shipped as the starting station. Coordinates are replaced by live readings. */
export const DEFAULT_STATION = {
  id: DEFAULT_STATION_ID,
  label: "Noah Weather Station",
  lat: 41.285,
  lon: -72.73,
  city: "Guilford",
  region: "CT",
  country: "US",
};

export function createDefaultSettings() {
  return {
    stations: [{ ...DEFAULT_STATION }],
    activeStationId: DEFAULT_STATION.id,
    apiKey: "",
    units: "f",
    badgeDecimals: false,
    refreshMinutes: 3,
    theme: "system",
    popupWidth: 760,
    locationOverride: null,
  };
}

export function stationPageUrl(stationId) {
  return `https://www.wunderground.com/dashboard/pws/${encodeURIComponent(stationId)}`;
}

export function normalizeStationId(value) {
  const id = String(value || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9]{4,20}$/.test(id)) return null;
  return id;
}

export function normalizeSettings(input) {
  const source = input && typeof input === "object" ? input : {};
  const hasStations = Array.isArray(source.stations);
  const stations = hasStations
    ? source.stations.map(normalizeStation).filter(Boolean)
    : createDefaultSettings().stations;
  let activeStationId = normalizeStationId(source.activeStationId) || stations[0]?.id || null;
  if (activeStationId && !stations.some((station) => station.id === activeStationId)) {
    activeStationId = stations[0]?.id || null;
  }
  const theme = source.theme === "light" || source.theme === "dark" || source.theme === "system"
    ? source.theme
    : "system";
  return {
    stations,
    activeStationId,
    apiKey: typeof source.apiKey === "string" ? source.apiKey.trim() : "",
    units: source.units === "c" ? "c" : "f",
    badgeDecimals: Boolean(source.badgeDecimals),
    refreshMinutes: clampInt(source.refreshMinutes, 1, 60, 3),
    theme,
    popupWidth: clampInt(source.popupWidth, 340, 760, 760),
    locationOverride: normalizeOverride(source.locationOverride),
  };
}

export function activeStation(settings) {
  return settings.stations.find((station) => station.id === settings.activeStationId) || null;
}

export function upsertStation(settings, station) {
  const normalized = normalizeStation(station);
  if (!normalized) return normalizeSettings(settings);
  const next = normalizeSettings(settings);
  const index = next.stations.findIndex((item) => item.id === normalized.id);
  if (index >= 0) next.stations[index] = { ...next.stations[index], ...normalized };
  else next.stations.push(normalized);
  next.activeStationId = normalized.id;
  return next;
}

function normalizeStation(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = normalizeStationId(raw.id);
  if (!id) return null;
  const station = {
    id,
    label: cleanText(raw.label, 60) || id,
  };
  const lat = Number(raw.lat);
  const lon = Number(raw.lon);
  if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
    station.lat = lat;
    station.lon = lon;
  }
  const city = cleanText(raw.city, 80);
  const region = cleanText(raw.region, 40);
  const country = cleanText(raw.country, 40);
  if (city) station.city = city;
  if (region) station.region = region;
  if (country) station.country = country;
  return station;
}

function normalizeOverride(value) {
  if (!value || typeof value !== "object") return null;
  const lat = Number(value.lat);
  const lon = Number(value.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return {
    lat,
    lon,
    label: cleanText(value.label, 120) || "",
  };
}

function cleanText(value, max) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function clampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}
