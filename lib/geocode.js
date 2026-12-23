import { browserHeaders, requestJson } from "./http.js";

export async function geocodeQuery(query, fetchImpl = globalThis.fetch) {
  const text = String(query || "").trim();
  if (!text) return [];
  if (/^\d{5}(?:-\d{4})?$/.test(text)) return geocodeZip(text.slice(0, 5), fetchImpl);
  return geocodeName(text, fetchImpl);
}

async function geocodeZip(zip, fetchImpl) {
  const response = await requestJson(`https://api.zippopotam.us/us/${zip}`, fetchImpl, {
    headers: browserHeaders({ Accept: "application/json" }),
  });
  if (response.status === 404) return [];
  if (response.status >= 400 || !response.json) throw new Error("ZIP lookup failed.");
  return (response.json.places || []).map((place) => ({
    lat: Number(place.latitude),
    lon: Number(place.longitude),
    label: `${place["place name"]}, ${place["state abbreviation"]} ${zip}`,
  })).filter(validPlace);
}

async function geocodeName(name, fetchImpl) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=en&format=json`;
  const response = await requestJson(url, fetchImpl, {
    headers: browserHeaders({ Accept: "application/json" }),
  });
  if (response.status >= 400 || !response.json) throw new Error("Place search failed.");
  return (response.json.results || []).map((place) => ({
    lat: place.latitude,
    lon: place.longitude,
    label: [place.name, place.admin1, place.country_code].filter(Boolean).join(", "),
  })).filter(validPlace);
}

function validPlace(place) {
  return Number.isFinite(place.lat) && Number.isFinite(place.lon);
}
