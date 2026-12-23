/** Conversions between the units Weather Underground, NWS, and Open-Meteo use. */

export const MPH_PER_KMH = 0.62137119223733;
export const KMH_PER_MPH = 1.609344;
export const HPA_PER_INHG = 33.8638866667;
export const MM_PER_INCH = 25.4;
export const METERS_PER_FOOT = 0.3048;

export function roundTo(value, digits = 0) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  const shifted = value * factor;
  const rounded = Math.sign(shifted) * Math.round(Math.abs(shifted));
  return rounded / factor;
}

export function formatFixed(value, digits = 0) {
  const rounded = roundTo(value, digits);
  if (rounded == null) return "—";
  return rounded.toFixed(digits);
}

export function fToC(fahrenheit) {
  if (!Number.isFinite(fahrenheit)) return null;
  return ((fahrenheit - 32) * 5) / 9;
}

export function cToF(celsius) {
  if (!Number.isFinite(celsius)) return null;
  return (celsius * 9) / 5 + 32;
}

export function mphToKmh(mph) {
  if (!Number.isFinite(mph)) return null;
  return mph * KMH_PER_MPH;
}

export function kmhToMph(kmh) {
  if (!Number.isFinite(kmh)) return null;
  return kmh / KMH_PER_MPH;
}

export function msToKmh(ms) {
  if (!Number.isFinite(ms)) return null;
  return ms * 3.6;
}

export function inHgToHpa(inHg) {
  if (!Number.isFinite(inHg)) return null;
  return inHg * HPA_PER_INHG;
}

export function hpaToInHg(hpa) {
  if (!Number.isFinite(hpa)) return null;
  return hpa / HPA_PER_INHG;
}

export function inchesToMm(inches) {
  if (!Number.isFinite(inches)) return null;
  return inches * MM_PER_INCH;
}

export function mmToInches(mm) {
  if (!Number.isFinite(mm)) return null;
  return mm / MM_PER_INCH;
}

export function feetToMeters(feet) {
  if (!Number.isFinite(feet)) return null;
  return feet * METERS_PER_FOOT;
}

export function metersToFeet(meters) {
  if (!Number.isFinite(meters)) return null;
  return meters / METERS_PER_FOOT;
}

/** @param {"imperial"|"metric"|"uk_hybrid"} system */
export function temperatureToC(value, system) {
  if (!Number.isFinite(value)) return null;
  return system === "imperial" ? fToC(value) : value;
}

/** @param {"imperial"|"metric"|"uk_hybrid"} system */
export function speedToKmh(value, system) {
  if (!Number.isFinite(value)) return null;
  return system === "metric" ? value : mphToKmh(value);
}

/** @param {"imperial"|"metric"|"uk_hybrid"} system */
export function pressureToHpa(value, system) {
  if (!Number.isFinite(value)) return null;
  return system === "imperial" ? inHgToHpa(value) : value;
}

/** @param {"imperial"|"metric"|"uk_hybrid"} system */
export function precipToMm(value, system) {
  if (!Number.isFinite(value)) return null;
  return system === "imperial" ? inchesToMm(value) : value;
}

/** @param {"imperial"|"metric"|"uk_hybrid"} system */
export function elevationToMeters(value, system) {
  if (!Number.isFinite(value)) return null;
  return system === "metric" ? value : feetToMeters(value);
}

/**
 * Display units follow the temperature toggle.
 * Fahrenheit pairs with mph, inHg, and inches.
 * Celsius pairs with km/h, hPa, and millimeters.
 */
export function formatTemp(tempC, units, digits = 0) {
  if (!Number.isFinite(tempC)) return "—";
  const value = units === "c" ? tempC : cToF(tempC);
  return `${formatFixed(value, digits)}°`;
}

export function formatTempValue(tempC, units, digits = 0) {
  if (!Number.isFinite(tempC)) return "—";
  const value = units === "c" ? tempC : cToF(tempC);
  return formatFixed(value, digits);
}

export function formatSpeed(kmh, units, digits = 0) {
  if (!Number.isFinite(kmh)) return "—";
  if (units === "c") return `${formatFixed(kmh, digits)} km/h`;
  return `${formatFixed(kmhToMph(kmh), digits)} mph`;
}

export function formatPressure(hpa, units) {
  if (!Number.isFinite(hpa)) return "—";
  if (units === "c") return `${formatFixed(hpa, 0)} hPa`;
  return `${formatFixed(hpaToInHg(hpa), 2)} inHg`;
}

export function formatPrecip(mm, units) {
  if (!Number.isFinite(mm)) return "—";
  if (units === "c") return `${formatFixed(mm, 1)} mm`;
  return `${formatFixed(mmToInches(mm), 2)} in`;
}

export function formatPrecipRate(mmPerHour, units) {
  if (!Number.isFinite(mmPerHour)) return "—";
  if (units === "c") return `${formatFixed(mmPerHour, 1)} mm/h`;
  return `${formatFixed(mmToInches(mmPerHour), 2)} in/hr`;
}

const CARDINALS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

export function cardinalFromDegrees(degrees) {
  if (!Number.isFinite(degrees)) return null;
  const normalized = ((degrees % 360) + 360) % 360;
  return CARDINALS[Math.round(normalized / 22.5) % 16];
}

export function parseWindPhrase(phrase) {
  if (!phrase || typeof phrase !== "string") {
    return { speedKmh: null, gustKmh: null };
  }
  const match = phrase.match(/([\d.]+)(?:\s*to\s*([\d.]+))?\s*(mph|km\/h|kmh|m\/s)?/i);
  if (!match) return { speedKmh: null, gustKmh: null };
  const unit = (match[3] || "mph").toLowerCase();
  const toKmh = (raw) => {
    const value = Number(raw);
    if (!Number.isFinite(value)) return null;
    if (unit === "m/s") return msToKmh(value);
    if (unit === "km/h" || unit === "kmh") return value;
    return mphToKmh(value);
  };
  return {
    speedKmh: toKmh(match[1]),
    gustKmh: match[2] ? toKmh(match[2]) : null,
  };
}

export function speedFromLabeledUnit(value, unitLabel) {
  if (!Number.isFinite(value)) return null;
  const unit = String(unitLabel || "").toLowerCase();
  if (unit.includes("mp/h") || unit.includes("mph")) return mphToKmh(value);
  if (unit.includes("m/s")) return msToKmh(value);
  return value;
}

export function tempFromLabeledUnit(value, unitLabel) {
  if (!Number.isFinite(value)) return null;
  if (String(unitLabel || "").includes("F")) return fToC(value);
  return value;
}
