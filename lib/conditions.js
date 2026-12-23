const WMO = {
  0: ["Clear", "clear"],
  1: ["Mostly clear", "partly"],
  2: ["Partly cloudy", "partly"],
  3: ["Overcast", "cloudy"],
  45: ["Fog", "fog"],
  48: ["Rime fog", "fog"],
  51: ["Light drizzle", "drizzle"],
  53: ["Drizzle", "drizzle"],
  55: ["Heavy drizzle", "drizzle"],
  56: ["Freezing drizzle", "sleet"],
  57: ["Freezing drizzle", "sleet"],
  61: ["Light rain", "rain"],
  63: ["Rain", "rain"],
  65: ["Heavy rain", "rain"],
  66: ["Freezing rain", "sleet"],
  67: ["Freezing rain", "sleet"],
  71: ["Light snow", "snow"],
  73: ["Snow", "snow"],
  75: ["Heavy snow", "snow"],
  77: ["Snow grains", "snow"],
  80: ["Rain showers", "rain"],
  81: ["Rain showers", "rain"],
  82: ["Violent rain showers", "rain"],
  85: ["Snow showers", "snow"],
  86: ["Heavy snow showers", "snow"],
  95: ["Thunderstorm", "thunder"],
  96: ["Thunderstorm with hail", "thunder"],
  99: ["Thunderstorm with hail", "thunder"],
};

export function describeWmo(code, isDay = true) {
  const entry = WMO[Number(code)];
  if (!entry) return { condition: "Unknown", icon: "unknown" };
  return { condition: entry[0], icon: specialize(entry[1], isDay) };
}

export function iconFromNws(iconUrl, isDaytime = true) {
  if (!iconUrl) return isDaytime ? "clear-day" : "clear-night";
  const path = String(iconUrl).split("?")[0].toLowerCase();
  const isNight = path.includes("/night/");
  const isDay = path.includes("/day/") ? true : isNight ? false : Boolean(isDaytime);
  const pieces = path.split("/");
  const land = pieces.indexOf("land");
  const tokens = (land >= 0 ? pieces.slice(land + 2) : pieces.slice(-1)).join("/");
  const primary = tokens.split("/")[0].split(",")[0].replace(/^wind_/, "");
  return mapNwsCode(primary, isDay, tokens.startsWith("wind_") && primary === tokens.split("/")[0].split(",")[0]);
}

function mapNwsCode(code, isDay, windOnly) {
  if (!code || windOnly) return "wind";
  if (code.startsWith("ts") || code.includes("thunder") || code.includes("tornado") || code.includes("hurricane") || code.includes("tropical")) {
    return "thunder";
  }
  if (code.includes("snow") || code.includes("blizzard")) return "snow";
  if (code.includes("sleet") || code.includes("fzra") || code.includes("ice")) return "sleet";
  if (code.includes("rain") || code.includes("shra") || code.includes("drizzle")) return "rain";
  if (code.includes("fog") || code === "haze" || code === "smoke" || code === "dust") return "fog";
  if (code === "ovc") return "cloudy";
  if (code === "bkn" || code === "sct" || code === "few") return specialize("partly", isDay);
  if (code === "skc" || code === "hot" || code === "cold" || code === "clear") return specialize("clear", isDay);
  if (code === "wind") return "wind";
  return specialize("partly", isDay);
}

function specialize(kind, isDay) {
  if (kind === "clear") return isDay ? "clear-day" : "clear-night";
  if (kind === "partly") return isDay ? "partly-day" : "partly-night";
  return kind;
}

export function iconTone(name) {
  if (!name) return "cloud";
  if (String(name).includes("night")) return "night";
  if (["rain", "drizzle", "snow", "sleet", "thunder"].includes(name)) return "precip";
  if (name === "clear-day" || name === "partly-day") return "day";
  return "cloud";
}
