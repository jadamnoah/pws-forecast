import { cToF, roundTo } from "./units.js";

/**
 * Chrome's toolbar badge shows about four characters before clipping.
 * Whole degrees always fit. One decimal is kept only when the text is
 * still four characters or fewer ("-9.9", "32.2", "99.9").
 */
export function formatBadgeText(temp, decimals) {
  if (!Number.isFinite(temp)) return "";
  if (!decimals) return clipBadge(String(Math.round(temp)));
  const text = roundTo(temp, 1).toFixed(1);
  if (text.length <= 4) return text;
  return clipBadge(String(Math.round(temp)));
}

function clipBadge(text) {
  return text.length <= 4 ? text : text.slice(0, 4);
}

/** Badge color is based on Fahrenheit so it stays stable when the display unit changes. */
export function colorForTempF(tempF) {
  if (!Number.isFinite(tempF)) return "#5c564e";
  if (tempF <= 15) return "#312e81";
  if (tempF <= 32) return "#1d4ed8";
  if (tempF <= 50) return "#0f766e";
  if (tempF <= 65) return "#3f6212";
  if (tempF <= 75) return "#a16207";
  if (tempF <= 85) return "#c2410c";
  if (tempF <= 95) return "#b91c1c";
  return "#7f1d1d";
}

export function badgeForReading({ tempC, units = "f", decimals = false } = {}) {
  if (!Number.isFinite(tempC)) {
    return { text: "", color: "#5c564e", textColor: "#ffffff" };
  }
  const tempF = cToF(tempC);
  const display = units === "c" ? tempC : tempF;
  return {
    text: formatBadgeText(display, decimals),
    color: colorForTempF(tempF),
    textColor: "#ffffff",
  };
}

export function formatTooltip({ stationName, tempText, feelsText, humidity, windText, highText, lowText, ageText } = {}) {
  const headline = stationName && tempText ? `${stationName} · ${tempText}` : stationName || "PWS Forecast";
  const details = [
    feelsText ? `Feels like ${feelsText}` : null,
    Number.isFinite(humidity) ? `Humidity ${Math.round(humidity)}%` : null,
    windText || null,
  ].filter(Boolean).join(" · ");
  const today = highText || lowText ? `Today ${highText || "—"} / ${lowText || "—"}` : null;
  return [headline, details, today, ageText].filter(Boolean).join("\n");
}
