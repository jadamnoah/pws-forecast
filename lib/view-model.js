import { formatTooltip, colorForTempF } from "./badge.js";
import { iconTone } from "./conditions.js";
import { activeStation, API_KEYS_URL, normalizeSettings, stationPageUrl } from "./settings.js";
import { formatAge, formatAlertWindow, formatDayName, formatHourLabel, localDateFromIso } from "./time.js";
import {
  cToF,
  cardinalFromDegrees,
  formatPrecip,
  formatPrecipRate,
  formatPressure,
  formatSpeed,
  formatTemp,
  formatTempValue,
} from "./units.js";

const SOURCE_LABELS = {
  "api-key": "From your Weather Underground API key",
  "dashboard-api": "From the public station page",
  "dashboard-html": "From the public station page",
};

export function buildViewModel({
  settings,
  cache = null,
  now = Date.now(),
  expandedAlerts = [],
  expandedDays = [],
} = {}) {
  const normalized = normalizeSettings(settings);
  const station = activeStation(normalized);
  const base = {
    mode: station ? "station" : "setup",
    theme: normalized.theme,
    popupWidth: normalized.popupWidth,
    units: normalized.units,
    unitButton: normalized.units === "c" ? "°C" : "°F",
    unitLabel: normalized.units === "c" ? "Switch to Fahrenheit" : "Switch to Celsius",
    apiKeysUrl: API_KEYS_URL,
  };
  if (!station) return { ...base, tooltip: "PWS Forecast" };

  const same = cache?.stationId === station.id ? cache : null;
  const observation = same?.observation || null;
  const forecast = same?.forecast || null;
  const displayName = stationLabel(station, observation);
  const place = placeLine(station, observation);
  const ageText = observation ? formatAge(observation.obsTimeUtc, now) : "";
  const today = todayRow(forecast);
  const highText = today ? formatTemp(today.highC, normalized.units, 0) : "";
  const lowText = today ? formatTemp(today.lowC, normalized.units, 0) : "";
  const highDisplay = highText === "—" ? "" : highText;
  const lowDisplay = lowText === "—" ? "" : lowText;
  const windText = observation ? windPhrase(observation, normalized.units) : "";
  const tempText = observation ? formatStationTemp(observation.tempC, normalized.units) : "";
  const feelsText = observation ? formatStationTemp(observation.feelsLikeC, normalized.units) : "";
  const tooltip = formatTooltip({
    stationName: displayName,
    tempText: tempText && tempText !== "—" ? tempText : "",
    feelsText: feelsText && feelsText !== "—" ? feelsText : "",
    humidity: observation?.humidity,
    windText,
    highText: highDisplay,
    lowText: lowDisplay,
    ageText,
  });

  const warnings = [];
  if (same?.stale) warnings.push("Couldn't refresh. Showing the last reading.");
  if (same?.warning) warnings.push(same.warning);
  if (observation && same?.error?.message) warnings.push(same.error.message);
  if (observation?.qcStatus === 0) warnings.push("Quality control flagged this reading.");

  const blockingError = !observation && same?.error
    ? { ...same.error, href: same.error.needsApiKey ? API_KEYS_URL : "" }
    : null;

  return {
    ...base,
    stationId: station.id,
    stationName: displayName,
    stationHref: stationPageUrl(station.id),
    stations: normalized.stations.map((item) => ({
      id: item.id,
      label: item.label || item.id,
      active: item.id === station.id,
    })),
    place,
    ageText,
    sourceText: SOURCE_LABELS[same?.source] || "",
    tempValue: observation ? formatStationValue(observation.tempC, normalized.units) : "—",
    tempText,
    feelsText,
    tempColor: observation && Number.isFinite(observation.tempC) ? colorForTempF(cToF(observation.tempC)) : "#5c564e",
    condition: currentCondition(forecast),
    todayHigh: highDisplay,
    todayLow: lowDisplay,
    metrics: observation ? metricsFor(observation, normalized.units) : [],
    alerts: (forecast?.alerts || []).map((alert) => ({
      ...alert,
      timing: formatAlertWindow(alert.onset, alert.ends),
      tone: alertTone(alert.severity),
      expanded: expandedAlerts.includes(alert.id),
    })),
    hourly: (forecast?.hourly || []).map((hour) => ({
      time: formatHourLabel(hour.time),
      temp: formatTemp(hour.tempC, normalized.units, 0),
      pop: formatPop(hour.pop),
      popLevel: popLevel(hour.pop),
      wind: hourlyWind(hour, normalized.units),
      icon: hour.icon || "unknown",
      tone: iconTone(hour.icon),
      condition: hour.condition || "",
    })),
    daily: dailyRows(forecast, normalized.units, expandedDays),
    forecastFooter: forecastFooter(forecast, normalized.units),
    forecastError: same?.forecastError || "",
    warning: warnings.filter(Boolean).join(" "),
    error: blockingError,
    hasObservation: Boolean(observation),
    tooltip,
  };
}

function stationLabel(station, observation) {
  if (station.label && station.label.toUpperCase() !== station.id) return station.label;
  return observation?.name || observation?.neighborhood || station.id;
}

function placeLine(station, observation) {
  const city = [observation?.city || station.city, observation?.region || station.region].filter(Boolean).join(", ");
  const neighborhood = observation?.neighborhood || "";
  if (neighborhood && !city.toLowerCase().includes(neighborhood.toLowerCase())) {
    return city ? `${neighborhood} · ${city}` : neighborhood;
  }
  return city;
}

function metricsFor(observation, units) {
  const cardinal = cardinalFromDegrees(observation.windDirDeg);
  const gust = Number.isFinite(observation.windGustKmh)
    ? `gust ${formatSpeed(observation.windGustKmh, units, 0).replace(/ .+$/, "")}`
    : "";
  const windDetail = [cardinal || "", gust].filter(Boolean).join(" · ");
  const metrics = [
    { id: "humidity", label: "Humidity", value: Number.isFinite(observation.humidity) ? `${Math.round(observation.humidity)}%` : "—" },
    { id: "dew", label: "Dew point", value: formatStationTemp(observation.dewPointC, units) },
    { id: "wind", label: "Wind", value: formatSpeed(observation.windSpeedKmh, units, 0), detail: windDetail },
    { id: "pressure", label: "Pressure", value: formatPressure(observation.pressureHpa, units) },
    {
      id: "rain",
      label: "Rain today",
      value: formatPrecip(observation.precipTotalMm, units),
      detail: formatPrecipRate(observation.precipRateMmH, units),
    },
  ];
  if (Number.isFinite(observation.uv)) {
    metrics.push({ id: "uv", label: "UV index", value: formatUv(observation.uv), detail: uvCategory(observation.uv) });
  }
  if (Number.isFinite(observation.solarWm2)) {
    metrics.push({
      id: "solar",
      label: "Solar",
      value: `${formatSolar(observation.solarWm2)} W/m²`,
    });
  }
  return metrics;
}

function windPhrase(observation, units) {
  const speed = formatSpeed(observation.windSpeedKmh, units, 0);
  const cardinal = cardinalFromDegrees(observation.windDirDeg);
  if (speed === "—") return "";
  return cardinal ? `${speed} ${cardinal}` : speed;
}

function hourlyWind(hour, units) {
  const speed = formatSpeed(hour.windSpeedKmh, units, 0);
  if (speed === "—") return hour.windCardinal || "";
  return hour.windCardinal ? `${speed} ${hour.windCardinal}` : speed;
}

function currentCondition(forecast) {
  return forecast?.hourly?.[0]?.condition || forecast?.daily?.[0]?.condition || "";
}

function todayRow(forecast) {
  const days = forecast?.daily || [];
  if (!days.length) return null;
  const todayDate = days[0].date || localDateFromIso(forecast?.hourly?.[0]?.time);
  return days.find((day) => day.date === todayDate) || days[0];
}

function dailyRows(forecast, units, expandedDays) {
  const days = forecast?.daily || [];
  const todayDate = days[0]?.date || null;
  const scale = temperatureScale(days);
  return days.map((day) => {
    const lowPct = percent(day.lowC ?? day.highC, scale);
    const highPct = percent(day.highC ?? day.lowC, scale);
    const start = lowPct == null || highPct == null ? 0 : Math.min(lowPct, highPct);
    const end = lowPct == null || highPct == null ? 0 : Math.max(lowPct, highPct);
    const name = day.name || formatDayName(day.date, todayDate);
    return {
      id: day.date || name,
      name,
      icon: day.icon || "unknown",
      tone: iconTone(day.icon),
      condition: day.condition || "",
      pop: formatPop(day.pop),
      popLevel: popLevel(day.pop),
      low: formatTemp(day.lowC, units, 0),
      high: formatTemp(day.highC, units, 0),
      barLeft: start,
      barWidth: Math.max(end - start, 3),
      summary: daySummary(day, forecast, units),
      expanded: expandedDays.includes(day.date || name),
    };
  });
}

function daySummary(day, forecast, units) {
  if (forecast?.source === "nws") {
    const parts = [day.summary, day.nightSummary && day.nightSummary !== day.summary ? day.nightSummary : ""]
      .filter(Boolean);
    if (parts.length) return parts.join("\n\n");
  }
  const high = formatTemp(day.highC, units, 0);
  const low = formatTemp(day.lowC, units, 0);
  const sentences = [day.condition || "Forecast"];
  if (high !== "—" || low !== "—") sentences.push(`High ${high}, low ${low}.`);
  if (day.pop != null) sentences.push(`Precipitation chance ${Math.round(day.pop)}%.`);
  return sentences.join(" ");
}

function forecastFooter(forecast, units) {
  if (!forecast) return "";
  const source = forecast.source === "nws" ? "Forecast from the National Weather Service" : "Forecast from Open-Meteo";
  const bits = [source];
  if (forecast.fallbackReason) bits.push("National Weather Service was unavailable");
  if (forecast.locationSource === "override" && forecast.locationLabel) {
    bits.push(`Location override: ${forecast.locationLabel}`);
  } else if (forecast.place) {
    bits.push(forecast.place);
  }
  if (units === "c" && forecast.source === "nws") bits.push("Narrative text is written in °F");
  return bits.join(" · ");
}

function temperatureScale(days) {
  const values = days.flatMap((day) => [day.lowC, day.highC]).filter(Number.isFinite);
  if (!values.length) return { min: 0, max: 1 };
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max - min < 0.5) return { min: min - 1, max: max + 1 };
  const pad = (max - min) * 0.08;
  return { min: min - pad, max: max + pad };
}

function percent(value, scale) {
  if (!Number.isFinite(value)) return null;
  return ((value - scale.min) / (scale.max - scale.min)) * 100;
}

function formatPop(pop) {
  if (!Number.isFinite(pop)) return "—";
  return `${Math.round(pop)}%`;
}

function popLevel(pop) {
  if (!Number.isFinite(pop)) return "none";
  if (pop >= 60) return "high";
  if (pop >= 30) return "mid";
  return "low";
}

function alertTone(severity) {
  if (severity === "Extreme" || severity === "Severe") return "severe";
  if (severity === "Moderate") return "moderate";
  return "minor";
}

function formatStationValue(tempC, units) {
  const text = formatTempValue(tempC, units, 1);
  return text.endsWith(".0") ? text.slice(0, -2) : text;
}

function formatStationTemp(tempC, units) {
  const text = formatTemp(tempC, units, 1);
  return text.replace(/\.0°$/, "°");
}

function formatUv(uv) {
  return Number.isInteger(uv) ? String(uv) : uv.toFixed(1);
}

function formatSolar(value) {
  return value >= 100 ? String(Math.round(value)) : value.toFixed(1);
}

function uvCategory(uv) {
  if (uv < 3) return "Low";
  if (uv < 6) return "Moderate";
  if (uv < 8) return "High";
  if (uv < 11) return "Very high";
  return "Extreme";
}
