import { loadForecast } from "./forecast.js";
import { loadStationObservation } from "./pws.js";
import { activeStation, normalizeSettings } from "./settings.js";

export function resolveForecastCoords(settings, observation, station) {
  if (settings.locationOverride) {
    const override = settings.locationOverride;
    return {
      lat: override.lat,
      lon: override.lon,
      label: override.label || `${override.lat.toFixed(3)}, ${override.lon.toFixed(3)}`,
      source: "override",
    };
  }
  if (observation && Number.isFinite(observation.lat) && Number.isFinite(observation.lon)) {
    return {
      lat: observation.lat,
      lon: observation.lon,
      label: placeLabel(observation.city || station?.city, observation.region || station?.region),
      source: "station",
    };
  }
  if (station && Number.isFinite(station.lat) && Number.isFinite(station.lon)) {
    return {
      lat: station.lat,
      lon: station.lon,
      label: placeLabel(station.city, station.region),
      source: "station-record",
    };
  }
  return null;
}

export async function performRefresh({
  settings,
  dashboardKey = null,
  previousCache = null,
  fetchImpl = globalThis.fetch,
  now = Date.now(),
} = {}) {
  const normalized = normalizeSettings(settings);
  const station = activeStation(normalized);
  if (!station) {
    return {
      cache: emptyCache(now),
      dashboardKey,
      learnedLabel: null,
    };
  }

  const observationResult = await loadStationObservation({
    stationId: station.id,
    apiKey: normalized.apiKey,
    cachedDashboardKey: dashboardKey,
    fetchImpl,
    now,
  });
  const coords = resolveForecastCoords(normalized, observationResult.observation, station);
  let forecast = null;
  let forecastError = null;
  if (!coords) {
    forecastError = "No latitude and longitude yet. Set a forecast location in Settings, or wait for the station to report coordinates.";
  } else {
    try {
      forecast = await loadForecast({ lat: coords.lat, lon: coords.lon, fetchImpl, now });
      forecast.locationLabel = coords.label || forecast.place || null;
      forecast.locationSource = coords.source;
    } catch (error) {
      forecastError = error.message || "Forecast unavailable.";
    }
  }

  let cache = {
    version: 1,
    fetchedAt: now,
    attemptedAt: now,
    stationId: station.id,
    observation: observationResult.observation,
    source: observationResult.source,
    warning: observationResult.warning,
    error: observationResult.error,
    forecast,
    forecastError,
    stale: false,
  };

  if (!cache.observation && previousCache?.stationId === station.id && previousCache.observation) {
    cache = {
      ...cache,
      observation: previousCache.observation,
      source: previousCache.source,
      forecast: cache.forecast || previousCache.forecast,
      forecastError: cache.forecast ? null : (cache.forecastError || previousCache.forecastError),
      stale: true,
      fetchedAt: previousCache.fetchedAt,
      attemptedAt: now,
    };
  }

  const learnedLabel = observationResult.observation?.name
    && (!station.label || station.label.toUpperCase() === station.id)
    ? observationResult.observation.name
    : null;

  return {
    cache,
    dashboardKey: observationResult.dashboardKey || dashboardKey,
    learnedLabel,
  };
}

function emptyCache(now) {
  return {
    version: 1,
    fetchedAt: now,
    attemptedAt: now,
    stationId: null,
    observation: null,
    source: null,
    warning: null,
    error: null,
    forecast: null,
    forecastError: null,
    stale: false,
  };
}

function placeLabel(city, region) {
  return [city, region].filter(Boolean).join(", ");
}
