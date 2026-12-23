import { browserHeaders, requestText } from "./http.js";
import { normalizeStationId } from "./settings.js";
import {
  elevationToMeters,
  precipToMm,
  pressureToHpa,
  speedToKmh,
  temperatureToC,
} from "./units.js";

export const API_KEYS_URL = "https://www.wunderground.com/member/api-keys";
export const NEEDS_KEY_MESSAGE = "Weather Underground didn't share public readings for this station. Add a free PWS API key and the extension will load it directly.";
const DASHBOARD_KEY_TTL_MS = 6 * 60 * 60 * 1000;

const BLOCKS = ["imperial", "metric", "uk_hybrid"];

export function observationUrl(stationId, apiKey) {
  const params = new URLSearchParams({
    stationId,
    format: "json",
    units: "e",
    numericPrecision: "decimal",
    apiKey,
  });
  return `https://api.weather.com/v2/pws/observations/current?${params.toString()}`;
}

export function dashboardUrl(stationId) {
  return `https://www.wunderground.com/dashboard/pws/${encodeURIComponent(stationId)}`;
}

export function extractDashboardApiKey(html) {
  if (!html) return null;
  const labeled = html.match(/"API_KEY"\s*:\s*"([A-Za-z0-9]{20,64})"/);
  if (labeled) return labeled[1];
  const query = html.match(/[?&]apiKey=([A-Za-z0-9]{20,64})/i);
  return query ? query[1] : null;
}

export function friendlyPwsError(status, bodyText) {
  if (status === 204 || (status < 400 && !bodyText)) {
    return {
      code: "no-data",
      needsApiKey: false,
      message: "This station hasn't reported in the last hour. Weather Underground only publishes observations newer than 60 minutes.",
    };
  }
  let apiMessage = "";
  try {
    const json = JSON.parse(bodyText);
    apiMessage = json?.errors?.[0]?.error?.message || "";
  } catch {
    apiMessage = "";
  }
  if (status === 401 || status === 403 || /apiKey/i.test(apiMessage)) {
    if (/invalid apiKey/i.test(apiMessage)) {
      return {
        code: "invalid-key",
        needsApiKey: true,
        message: "That Weather Underground API key isn't valid. Check it for typos, or clear the key to try the public station page.",
      };
    }
    if (/missing apiKey/i.test(apiMessage)) {
      return {
        code: "missing-key",
        needsApiKey: true,
        message: "Weather Underground asked for a PWS API key for this request.",
      };
    }
    return {
      code: "forbidden",
      needsApiKey: true,
      message: "Weather Underground refused the API key. Add a free key from your Weather Underground account in Settings.",
    };
  }
  if (status >= 400) {
    return {
      code: "http",
      needsApiKey: false,
      message: `Weather Underground returned an error (${status}).`,
    };
  }
  return null;
}

export function parseObservationResponse(json) {
  const raw = json?.observations?.[0];
  if (!raw) return null;
  const blockName = BLOCKS.find((name) => raw[name] && typeof raw[name] === "object");
  if (!blockName) return null;
  const block = raw[blockName];
  const tempC = temperatureToC(number(block.temp), blockName);
  const heatC = temperatureToC(number(block.heatIndex), blockName);
  const chillC = temperatureToC(number(block.windChill), blockName);
  return {
    stationId: raw.stationID || null,
    name: null,
    neighborhood: raw.neighborhood || null,
    city: null,
    region: null,
    country: raw.country || null,
    lat: number(raw.lat),
    lon: number(raw.lon),
    elevationM: elevationToMeters(number(block.elev), blockName),
    obsTimeUtc: observationTime(raw),
    tempC,
    feelsLikeC: pickFeelsLike(tempC, heatC, chillC),
    dewPointC: temperatureToC(number(block.dewpt), blockName),
    humidity: number(raw.humidity),
    windSpeedKmh: speedToKmh(number(block.windSpeed), blockName),
    windGustKmh: speedToKmh(number(block.windGust), blockName),
    windDirDeg: number(raw.winddir),
    pressureHpa: pressureToHpa(number(block.pressure), blockName),
    precipRateMmH: precipToMm(number(block.precipRate), blockName),
    precipTotalMm: precipToMm(number(block.precipTotal), blockName),
    uv: number(raw.uv),
    solarWm2: number(raw.solarRadiation),
    qcStatus: number(raw.qcStatus),
  };
}

export function parseDashboardHtml(html) {
  const text = String(html || "");
  const apiKey = extractDashboardApiKey(text);
  const meta = parseDashboardMeta(text);
  const tempTag = findTag(text, "temp-widget-view");
  if (!tempTag) return { apiKey, meta, observation: null };
  const tempAttrs = parseAttributes(tempTag);
  const system = systemFromUnitCode(tempAttrs["data-unit"]);
  const humidity = parseAttributes(findTag(text, "humidity-widget-view") || "");
  const wind = parseAttributes(findTag(text, "wind-widget-view") || "");
  const rain = parseAttributes(findTag(text, "rain-widget-view") || "");
  const pressure = parseAttributes(findTag(text, "pressure-widget-view") || "");
  const uv = parseAttributes(findTag(text, "uv-widget-view") || "");
  const solar = parseAttributes(findTag(text, "solar-radiation-widget-view") || "");
  const status = parseAttributes(findTag(text, "pws-status") || "");
  const air = number(tempAttrs["data-temp"]);
  const feels = number(tempAttrs["data-feels-like"]);
  if (air == null) return { apiKey, meta, observation: null };
  const tempC = temperatureToC(air, system);
  const feelsC = feels == null ? tempC : temperatureToC(feels, system);
  const stationId = normalizeStationId(tempAttrs["data-pws-id"] || meta.stationId);
  return {
    apiKey,
    meta,
    observation: {
      stationId,
      name: meta.name || null,
      neighborhood: meta.neighborhood || null,
      city: meta.city || null,
      region: meta.region || null,
      country: meta.country || null,
      lat: meta.lat ?? null,
      lon: meta.lon ?? null,
      elevationM: meta.elevationM ?? null,
      obsTimeUtc: parseLooseDate(status["data-obs-time-utc"]),
      tempC,
      feelsLikeC: feelsC,
      dewPointC: temperatureToC(number(humidity["data-dew-point"]), system),
      humidity: number(humidity["data-humidity"]),
      windSpeedKmh: speedToKmh(number(wind["data-wind-speed"]), system),
      windGustKmh: speedToKmh(number(wind["data-wind-gust"]), system),
      windDirDeg: number(wind["data-wind-dir"]),
      pressureHpa: pressureToHpa(number(pressure["data-pressure"]), system),
      precipRateMmH: precipToMm(number(rain["data-precip-rate"]), system),
      precipTotalMm: precipToMm(number(rain["data-precip-total"]), system),
      uv: number(uv["data-uv"]),
      solarWm2: number(solar["data-solar-radiation"]),
      qcStatus: null,
    },
  };
}

export function parseSignedDegrees(text) {
  if (!text) return null;
  const match = String(text).match(/(-?\d+(?:\.\d+)?)\s*°?\s*([NSEW])?/i);
  if (!match) return null;
  let value = Number(match[1]);
  const hemisphere = (match[2] || "").toUpperCase();
  if (hemisphere === "S" || hemisphere === "W") value = -Math.abs(value);
  if (hemisphere === "N" || hemisphere === "E") value = Math.abs(value);
  return Number.isFinite(value) ? value : null;
}

export function parseElevation(text) {
  if (!text) return null;
  const match = String(text).match(/(-?\d+(?:\.\d+)?)\s*(ft|feet|m|meters)?/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const unit = (match[2] || "m").toLowerCase();
  return unit.startsWith("f") ? value * 0.3048 : value;
}

/**
 * Load the current observation.
 * A user-supplied key calls api.weather.com directly.
 * With no key, the public dashboard is fetched. The page's own feed is tried
 * first, then the readings rendered in the page. If neither is available,
 * the error asks for a free Weather Underground PWS key.
 */
export async function loadStationObservation({
  stationId,
  apiKey = "",
  cachedDashboardKey = null,
  fetchImpl = globalThis.fetch,
  now = Date.now(),
} = {}) {
  const id = normalizeStationId(stationId);
  if (!id) {
    return result({
      error: {
        code: "bad-id",
        needsApiKey: false,
        message: "Enter a station ID such as KCTGUILF56.",
      },
      dashboardKey: cachedDashboardKey,
    });
  }

  const userKey = String(apiKey || "").trim();
  if (userKey) {
    const direct = await readApi(id, userKey, fetchImpl);
    if (direct.observation) {
      return result({
        observation: { ...direct.observation, stationId: direct.observation.stationId || id },
        source: "api-key",
        dashboardKey: cachedDashboardKey,
      });
    }
    const fallback = await loadFromDashboard(id, cachedDashboardKey, fetchImpl, now);
    if (fallback.observation) {
      return result({
        ...fallback,
        warning: `${direct.error?.message || "The API key didn't work."} Showing the public station page instead.`,
      });
    }
    return result({
      error: direct.error || fallback.error,
      dashboardKey: fallback.dashboardKey,
    });
  }

  return loadFromDashboard(id, cachedDashboardKey, fetchImpl, now);
}

async function loadFromDashboard(id, cachedDashboardKey, fetchImpl, now) {
  let dashboardKey = keyFresh(cachedDashboardKey, now) ? cachedDashboardKey : null;
  let apiError = null;
  if (dashboardKey) {
    const cached = await readApi(id, dashboardKey.value, fetchImpl);
    if (cached.observation) {
      return result({
        observation: { ...cached.observation, stationId: cached.observation.stationId || id },
        source: "dashboard-api",
        dashboardKey,
      });
    }
    apiError = cached.error;
    if (cached.error?.needsApiKey) dashboardKey = null;
  }

  let html = "";
  try {
    const response = await requestText(dashboardUrl(id), fetchImpl, {
      headers: browserHeaders({ Accept: "text/html,application/xhtml+xml" }),
    });
    if (response.status >= 400) {
      return result({
        error: apiError?.code === "no-data" ? apiError : needsKeyError(),
        dashboardKey,
      });
    }
    html = response.text;
  } catch {
    return result({
      error: apiError?.code === "no-data"
        ? apiError
        : {
          code: "network",
          needsApiKey: true,
          message: "Couldn't open the public station page. Check the connection, or add a free PWS API key.",
        },
      dashboardKey,
    });
  }

  if (!html.toUpperCase().includes(id)) {
    return result({ error: apiError?.code === "no-data" ? apiError : needsKeyError(), dashboardKey });
  }

  const parsed = parseDashboardHtml(html);
  if (parsed.apiKey) dashboardKey = { value: parsed.apiKey, fetchedAt: now };
  if (parsed.apiKey) {
    const viaPage = await readApi(id, parsed.apiKey, fetchImpl);
    if (viaPage.observation) {
      return result({
        observation: withMeta({ ...viaPage.observation, stationId: viaPage.observation.stationId || id }, parsed.meta),
        source: "dashboard-api",
        dashboardKey,
      });
    }
    apiError = viaPage.error || apiError;
  }
  if (parsed.observation) {
    return result({
      observation: withMeta(parsed.observation, parsed.meta),
      source: "dashboard-html",
      dashboardKey,
    });
  }
  if (apiError?.code === "no-data") return result({ error: apiError, dashboardKey });
  return result({ error: needsKeyError(), dashboardKey });
}

async function readApi(id, apiKey, fetchImpl) {
  try {
    const response = await requestText(observationUrl(id, apiKey), fetchImpl, {
      headers: browserHeaders({ Accept: "application/json" }),
    });
    const error = friendlyPwsError(response.status, response.text);
    if (error) return { observation: null, error };
    let json;
    try {
      json = JSON.parse(response.text);
    } catch {
      return {
        observation: null,
        error: {
          code: "bad-json",
          needsApiKey: false,
          message: "Weather Underground returned a reading that couldn't be read.",
        },
      };
    }
    const observation = parseObservationResponse(json);
    if (!observation) {
      return {
        observation: null,
        error: {
          code: "no-data",
          needsApiKey: false,
          message: "Weather Underground returned no current observation for this station.",
        },
      };
    }
    return { observation, error: null };
  } catch (error) {
    return {
      observation: null,
      error: {
        code: error.code || "network",
        needsApiKey: false,
        message: error.code === "timeout" ? "Weather Underground took too long to answer." : "Couldn't reach api.weather.com.",
      },
    };
  }
}

function result({ observation = null, source = null, warning = null, error = null, dashboardKey = null }) {
  return { observation, source, warning, error, dashboardKey };
}

function needsKeyError() {
  return { code: "needs-key", needsApiKey: true, message: NEEDS_KEY_MESSAGE };
}

function keyFresh(cached, now) {
  return Boolean(cached?.value) && Number.isFinite(cached.fetchedAt) && now - cached.fetchedAt < DASHBOARD_KEY_TTL_MS;
}

function withMeta(observation, meta) {
  if (!observation) return null;
  if (!meta) return observation;
  return {
    ...observation,
    name: observation.name || meta.name || null,
    neighborhood: observation.neighborhood || meta.neighborhood || null,
    city: observation.city || meta.city || null,
    region: observation.region || meta.region || null,
    country: observation.country || meta.country || null,
    lat: observation.lat ?? meta.lat ?? null,
    lon: observation.lon ?? meta.lon ?? null,
    elevationM: observation.elevationM ?? meta.elevationM ?? null,
  };
}

function parseDashboardMeta(html) {
  const heading = html.match(/<h1>([^<]+)<\/h1>/i)?.[1]?.trim() || "";
  const stationId = normalizeStationId(labeledValue(html, "Station ID"));
  let name = labeledValue(html, "Name");
  if (!name && heading) {
    name = stationId ? heading.replace(new RegExp(`\\s*-\\s*${stationId}\\s*$`, "i"), "").trim() : heading;
  }
  return {
    stationId,
    name: name || null,
    city: labeledValue(html, "City"),
    region: labeledValue(html, "State"),
    country: labeledValue(html, "Country"),
    lat: parseSignedDegrees(labeledValue(html, "Latitude")),
    lon: parseSignedDegrees(labeledValue(html, "Longitude")),
    elevationM: parseElevation(labeledValue(html, "Elevation")),
    neighborhood: null,
  };
}

function labeledValue(html, label) {
  const match = html.match(new RegExp(`<span>\\s*${label}\\s*:?\\s*</span>\\s*<span>([^<]*)</span>`, "i"));
  return match ? decodeHtml(match[1]).trim() || null : null;
}

function findTag(html, tagName) {
  const match = String(html).match(new RegExp(`<${tagName}\\b[^>]*>`, "i"));
  return match ? match[0] : "";
}

export function parseAttributes(tag) {
  const attrs = {};
  const pattern = /([A-Za-z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
  let match;
  while ((match = pattern.exec(tag))) {
    attrs[match[1].toLowerCase()] = decodeHtml(match[2]);
  }
  return attrs;
}

function decodeHtml(value) {
  return String(value)
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function systemFromUnitCode(code) {
  if (code === "m") return "metric";
  if (code === "h") return "uk_hybrid";
  return "imperial";
}

function pickFeelsLike(tempC, heatC, chillC) {
  if (!Number.isFinite(tempC)) return null;
  const heat = Number.isFinite(heatC) ? heatC : tempC;
  const chill = Number.isFinite(chillC) ? chillC : tempC;
  if (heat > tempC + 0.05) return heat;
  if (chill < tempC - 0.05) return chill;
  return tempC;
}

function observationTime(raw) {
  if (raw.obsTimeUtc) {
    const parsed = Date.parse(raw.obsTimeUtc);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  const epoch = number(raw.epoch);
  if (epoch == null) return null;
  const ms = epoch > 1e12 ? epoch : epoch * 1000;
  return new Date(ms).toISOString();
}

function parseLooseDate(value) {
  if (!value) return null;
  const cleaned = String(value).replace(/\s*\([^)]*\)\s*$/, "");
  const parsed = Date.parse(cleaned);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function number(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
