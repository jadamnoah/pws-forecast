import { iconFromNws, describeWmo } from "./conditions.js";
import { browserHeaders, requestJson } from "./http.js";
import { cardinalFromDegrees, fToC, parseWindPhrase, speedFromLabeledUnit, tempFromLabeledUnit } from "./units.js";

export function trimCoord(value) {
  return Number(value).toFixed(4);
}

export function normalizeNwsHourly(payload, { now = null, limit = 24 } = {}) {
  const periods = payload?.properties?.periods || [];
  const rows = [];
  for (const period of periods) {
    if (now != null) {
      const end = Date.parse(period.endTime || period.startTime || "");
      if (Number.isFinite(end) && end <= now) continue;
    }
    rows.push(hourlyFromNws(period));
    if (rows.length >= limit) break;
  }
  return rows;
}

export function normalizeNwsDaily(payload, { limit = 7 } = {}) {
  const periods = payload?.properties?.periods || [];
  const days = [];
  const byDate = new Map();
  for (const period of periods) {
    const date = String(period.startTime || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    let day = byDate.get(date);
    if (!day) {
      day = blankDay(date);
      byDate.set(date, day);
      days.push(day);
    }
    const tempC = nwsTempToC(period.temperature, period.temperatureUnit);
    const pop = period.probabilityOfPrecipitation?.value;
    if (pop != null && Number.isFinite(Number(pop))) {
      day.pop = Math.max(day.pop ?? 0, Number(pop));
    }
    const wind = parseWindPhrase(period.windSpeed);
    if (period.isDaytime) {
      day.highC = tempC;
      day.name = period.name || day.name;
      day.condition = period.shortForecast || day.condition;
      day.summary = period.detailedForecast || period.shortForecast || day.summary;
      day.icon = iconFromNws(period.icon, true);
      day.windSpeedKmh = wind.speedKmh;
      day.windGustKmh = wind.gustKmh;
      day.windCardinal = period.windDirection || null;
    } else {
      day.lowC = tempC;
      if (!day.name) day.name = period.name || null;
      if (!day.condition) day.condition = period.shortForecast || null;
      if (!day.icon) day.icon = iconFromNws(period.icon, false);
      day.nightSummary = period.detailedForecast || period.shortForecast || null;
      if (day.windSpeedKmh == null) {
        day.windSpeedKmh = wind.speedKmh;
        day.windGustKmh = wind.gustKmh;
        day.windCardinal = period.windDirection || day.windCardinal;
      }
    }
  }
  return days.slice(0, limit);
}

export function normalizeNwsAlerts(payload) {
  const rank = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };
  const alerts = (payload?.features || []).map((feature) => {
    const properties = feature?.properties || {};
    return {
      id: String(feature?.id || properties.id || properties.headline || properties.event || "alert"),
      event: properties.event || "Weather alert",
      headline: properties.headline || properties.event || "Weather alert",
      severity: properties.severity || "Unknown",
      urgency: properties.urgency || "",
      description: properties.description || "",
      instruction: properties.instruction || "",
      onset: properties.onset || properties.effective || null,
      ends: properties.ends || properties.expires || null,
      sender: properties.senderName || "",
    };
  });
  alerts.sort((a, b) => (rank[a.severity] ?? 5) - (rank[b.severity] ?? 5));
  return alerts;
}

export function normalizeOpenMeteo(payload, { limitHours = 24, limitDays = 7 } = {}) {
  const hourly = payload?.hourly || {};
  const hourlyUnits = payload?.hourly_units || {};
  const times = hourly.time || [];
  let start = 0;
  if (payload?.current?.time) {
    const index = times.indexOf(payload.current.time);
    if (index >= 0) start = index;
  }
  const hours = [];
  for (let index = start; index < times.length && hours.length < limitHours; index += 1) {
    const isDay = hourly.is_day?.[index] !== 0;
    const described = describeWmo(hourly.weather_code?.[index], isDay);
    hours.push({
      time: times[index],
      tempC: tempFromLabeledUnit(number(hourly.temperature_2m?.[index]), hourlyUnits.temperature_2m),
      pop: number(hourly.precipitation_probability?.[index]),
      windSpeedKmh: speedFromLabeledUnit(number(hourly.wind_speed_10m?.[index]), hourlyUnits.wind_speed_10m),
      windGustKmh: null,
      windCardinal: cardinalFromDegrees(number(hourly.wind_direction_10m?.[index])),
      icon: described.icon,
      condition: described.condition,
      isDay,
    });
  }

  const daily = payload?.daily || {};
  const dailyUnits = payload?.daily_units || {};
  const days = [];
  const dates = daily.time || [];
  for (let index = 0; index < dates.length && days.length < limitDays; index += 1) {
    const described = describeWmo(daily.weather_code?.[index], true);
    days.push({
      ...blankDay(dates[index]),
      highC: tempFromLabeledUnit(number(daily.temperature_2m_max?.[index]), dailyUnits.temperature_2m_max),
      lowC: tempFromLabeledUnit(number(daily.temperature_2m_min?.[index]), dailyUnits.temperature_2m_min),
      pop: number(daily.precipitation_probability_max?.[index]),
      icon: described.icon,
      condition: described.condition,
    });
  }

  return {
    source: "open-meteo",
    timezone: payload?.timezone || null,
    place: null,
    office: null,
    hourly: hours,
    daily: days,
    alerts: [],
    updatedAt: payload?.current?.time || null,
    fallbackReason: null,
  };
}

export function openMeteoUrl(lat, lon) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m",
    hourly: "temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
    timezone: "auto",
    forecast_days: "7",
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

export async function loadForecast({ lat, lon, fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("A latitude and longitude are required for the forecast.");
  }
  let nwsError = null;
  try {
    return await loadNwsForecast({ lat, lon, fetchImpl, now });
  } catch (error) {
    nwsError = error;
  }
  try {
    const forecast = normalizeOpenMeteo(await fetchOpenMeteo(lat, lon, fetchImpl));
    forecast.fallbackReason = nwsError?.message || null;
    return forecast;
  } catch (error) {
    const first = nwsError?.message ? `${nwsError.message} ` : "";
    throw new Error(`${first}${error.message || "Open-Meteo could not load a forecast."}`.trim());
  }
}

async function loadNwsForecast({ lat, lon, fetchImpl, now }) {
  const headers = browserHeaders({ Accept: "application/geo+json, application/json" });
  const pointUrl = `https://api.weather.gov/points/${trimCoord(lat)},${trimCoord(lon)}`;
  const points = await requestJson(pointUrl, fetchImpl, { headers });
  if (points.status === 404) throw new Error("The National Weather Service has no forecast for this location.");
  if (points.status >= 400 || !points.json?.properties) {
    throw new Error(`National Weather Service points lookup failed (${points.status}).`);
  }
  const properties = points.json.properties;
  if (!properties.forecast || !properties.forecastHourly) {
    throw new Error("National Weather Service did not return forecast links.");
  }
  const alertUrl = `https://api.weather.gov/alerts/active?point=${trimCoord(lat)},${trimCoord(lon)}`;
  const [daily, hourly, alerts] = await Promise.all([
    requestJson(properties.forecast, fetchImpl, { headers }),
    requestJson(properties.forecastHourly, fetchImpl, { headers }),
    requestJson(alertUrl, fetchImpl, { headers }).catch(() => null),
  ]);
  if (daily.status >= 400 || hourly.status >= 400 || !daily.json || !hourly.json) {
    throw new Error(`National Weather Service forecast failed (${daily.status}/${hourly.status}).`);
  }
  const relative = properties.relativeLocation?.properties;
  return {
    source: "nws",
    timezone: properties.timeZone || null,
    place: relative ? [relative.city, relative.state].filter(Boolean).join(", ") : null,
    office: properties.cwa || null,
    hourly: normalizeNwsHourly(hourly.json, { now, limit: 24 }),
    daily: normalizeNwsDaily(daily.json, { limit: 7 }),
    alerts: alerts && alerts.status < 400 && alerts.json ? normalizeNwsAlerts(alerts.json) : [],
    updatedAt: daily.json?.properties?.updated || hourly.json?.properties?.updated || null,
    fallbackReason: null,
  };
}

async function fetchOpenMeteo(lat, lon, fetchImpl) {
  const response = await requestJson(openMeteoUrl(lat, lon), fetchImpl, {
    headers: browserHeaders({ Accept: "application/json" }),
  });
  if (response.status >= 400 || !response.json?.hourly) {
    throw new Error(`Open-Meteo forecast failed (${response.status}).`);
  }
  return response.json;
}

function hourlyFromNws(period) {
  const wind = parseWindPhrase(period.windSpeed);
  const isDay = period.isDaytime !== false;
  return {
    time: period.startTime,
    tempC: nwsTempToC(period.temperature, period.temperatureUnit),
    pop: number(period.probabilityOfPrecipitation?.value),
    windSpeedKmh: wind.speedKmh,
    windGustKmh: wind.gustKmh,
    windCardinal: period.windDirection || null,
    icon: iconFromNws(period.icon, isDay),
    condition: period.shortForecast || "",
    isDay,
  };
}

function nwsTempToC(value, unit) {
  if (!Number.isFinite(Number(value))) return null;
  return String(unit || "F").toUpperCase() === "C" ? Number(value) : fToC(Number(value));
}

function blankDay(date) {
  return {
    date,
    name: null,
    highC: null,
    lowC: null,
    pop: null,
    icon: null,
    condition: null,
    summary: null,
    nightSummary: null,
    windSpeedKmh: null,
    windGustKmh: null,
    windCardinal: null,
  };
}

function number(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
