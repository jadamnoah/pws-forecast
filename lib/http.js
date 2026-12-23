export function browserHeaders(extra = {}) {
  return {
    Accept: "application/json",
    "User-Agent": "PWSForecast/1.0 (Chrome extension; personal weather station)",
    ...extra,
  };
}

function timeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

export async function requestText(url, fetchImpl = globalThis.fetch, { headers, timeout = 20000 } = {}) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers,
      cache: "no-store",
      signal: timeoutSignal(timeout),
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    const wrapped = new Error(timedOut ? "The request timed out." : "The network request failed.");
    wrapped.cause = error;
    wrapped.code = timedOut ? "timeout" : "network";
    throw wrapped;
  }
  const text = await response.text();
  return { status: response.status, ok: response.ok, text };
}

export async function requestJson(url, fetchImpl = globalThis.fetch, options = {}) {
  const response = await requestText(url, fetchImpl, options);
  let json = null;
  if (response.text) {
    try {
      json = JSON.parse(response.text);
    } catch {
      json = null;
    }
  }
  return { status: response.status, ok: response.ok, json, text: response.text };
}
