import { gearIcon, refreshIcon, weatherIcon } from "../lib/icons.js";
import { createDefaultSettings, DEFAULT_STATION, normalizeSettings, normalizeStationId } from "../lib/settings.js";
import { buildViewModel } from "../lib/view-model.js";
import { el, iconSpan } from "../shared/dom.js";

const app = document.querySelector("#app");
const expandedAlerts = new Set();
const expandedDays = new Set();
let refreshing = false;
let state = { settings: createDefaultSettings(), cache: null };

const params = new URLSearchParams(location.search);
if (params.get("preview")) {
  const demo = await import("../preview/demo.js");
  state = params.get("preview") === "setup" ? demo.setupState : demo.demoState;
  if (params.get("theme")) state = { ...state, settings: { ...state.settings, theme: params.get("theme") } };
  paint();
} else {
  await boot();
}

async function boot() {
  try {
    state = await chrome.runtime.sendMessage({ type: "get-state" });
    state.settings = normalizeSettings(state.settings);
  } catch {
    state = { settings: createDefaultSettings(), cache: null, loadError: "Couldn't reach the background worker. Reload the extension from chrome://extensions." };
  }
  paint();
  chrome.storage.onChanged.addListener(() => {
    refreshFromStorage();
  });
  const age = Date.now() - (state.cache?.fetchedAt || 0);
  if (!state.cache?.observation || age > 30_000) {
    await requestRefresh();
  }
}

async function refreshFromStorage() {
  const stored = await chrome.storage.local.get(["settings", "cache"]);
  state = { ...state, settings: normalizeSettings(stored.settings), cache: stored.cache || null };
  paint();
}

async function requestRefresh() {
  if (!globalThis.chrome?.runtime?.sendMessage) return;
  refreshing = true;
  paint();
  try {
    await chrome.runtime.sendMessage({ type: "refresh" });
    await refreshFromStorage();
  } catch {
    state = { ...state, loadError: "Couldn't refresh. Reload the extension from chrome://extensions." };
  } finally {
    refreshing = false;
    paint();
  }
}

function paint() {
  const model = buildViewModel({
    settings: state.settings,
    cache: state.cache,
    now: Date.now(),
    expandedAlerts: [...expandedAlerts],
    expandedDays: [...expandedDays],
  });
  if (state.loadError && !model.error) model.error = { message: state.loadError, needsApiKey: false };
  render(app, model, { refreshing });
}

function render(root, model, ui) {
  document.documentElement.dataset.theme = model.theme || "system";
  document.documentElement.style.setProperty("--popup-width", `${model.popupWidth || 760}px`);
  root.replaceChildren(model.mode === "setup" ? renderSetup(model) : renderStation(model, ui));
}

function renderStation(model, ui) {
  return el("div", { class: "panel" }, [
    el("div", { class: "temp-bar", style: `background:${model.tempColor}` }),
    el("header", { class: "header" }, [
      el("div", { class: "identity" }, [
        model.stations.length > 1
          ? el("select", {
            class: "station-switch",
            "aria-label": "Station",
            onchange: (event) => switchStation(event.target.value),
          }, model.stations.map((station) => el("option", {
            value: station.id,
            text: `${station.label} (${station.id})`,
            selected: station.active ? "selected" : null,
          })))
          : null,
        el("a", {
          class: "station-link",
          href: model.stationHref,
          target: "_blank",
          rel: "noopener noreferrer",
        }, [model.stationName, el("span", { class: "ext", "aria-hidden": "true", text: "↗" })]),
        model.place ? el("p", { class: "place", text: model.place }) : null,
        el("p", { class: "meta", text: [model.ageText, model.sourceText].filter(Boolean).join(" · ") || model.stationId }),
      ]),
      el("div", { class: "tools" }, [
        el("button", {
          class: "unit-btn",
          type: "button",
          "aria-label": model.unitLabel,
          onclick: toggleUnits,
          text: model.unitButton,
        }),
        el("button", {
          class: ui.refreshing ? "tool spin" : "tool",
          type: "button",
          "aria-label": "Refresh",
          disabled: ui.refreshing,
          onclick: () => requestRefresh(),
        }, [iconSpan(refreshIcon, "glyph")]),
        el("button", {
          class: "tool",
          type: "button",
          "aria-label": "Settings",
          onclick: () => {
            if (globalThis.chrome?.runtime?.openOptionsPage) chrome.runtime.openOptionsPage();
          },
        }, [iconSpan(gearIcon, "glyph")]),
      ]),
    ]),
    model.hasObservation ? el("section", { class: "hero" }, [
      el("div", {}, [
        el("p", { class: "temp" }, [
          model.tempValue,
          el("i", { style: `color:${model.tempColor}`, text: "°" }),
        ]),
        model.hasObservation ? el("p", { class: "feels", text: `Feels like ${model.feelsText}` }) : null,
      ]),
      el("div", { class: "hero-side" }, [
        model.condition ? el("p", { class: "condition", text: model.condition }) : null,
        model.todayHigh || model.todayLow
          ? el("p", { class: "today-line", text: `Today ${model.todayHigh || "—"} / ${model.todayLow || "—"}` })
          : null,
      ]),
    ]) : null,
    model.hasObservation ? el("section", { class: "metrics" }, model.metrics.map((metric) => el("div", { class: "metric" }, [
      el("span", { class: "label", text: metric.label }),
      el("span", { class: "value", text: metric.value }),
      metric.detail ? el("span", { class: "detail", text: metric.detail }) : null,
    ]))) : null,
    el("div", { class: "forecast" }, [
      model.error ? renderError(model.error) : null,
      model.warning ? el("p", { class: "note", text: model.warning }) : null,
      ...model.alerts.map(renderAlert),
      el("h2", { class: "section-label", text: "Next 24 hours" }),
      model.hourly.length
        ? el("div", { class: "hours" }, model.hourly.map(renderHour))
        : el("p", { class: "empty", text: model.forecastError || "Hourly forecast unavailable." }),
      el("h2", { class: "section-label", text: "7-day forecast" }),
      el("div", { class: "days" }, [
        ...(model.daily.length
          ? model.daily.map(renderDay)
          : [el("p", { class: "empty", text: model.forecastError || "Daily forecast unavailable." })]),
        model.forecastFooter ? el("p", { class: "footer", text: model.forecastFooter }) : null,
      ]),
    ]),
  ]);
}

function renderError(error) {
  return el("div", { class: "banner" }, [
    el("p", { text: error.message, style: "margin:0" }),
    error.needsApiKey ? el("p", { style: "margin:6px 0 0" }, [
      el("a", { href: error.href, target: "_blank", rel: "noopener noreferrer", text: "Get a free Weather Underground API key" }),
    ]) : null,
  ]);
}

function renderAlert(alert) {
  return el("button", {
    class: `alert ${alert.tone}`,
    type: "button",
    "aria-expanded": alert.expanded ? "true" : "false",
    onclick: () => {
      if (expandedAlerts.has(alert.id)) expandedAlerts.delete(alert.id);
      else expandedAlerts.add(alert.id);
      paint();
    },
  }, [
    el("span", { class: "alert-top" }, [
      el("span", { class: "alert-event", text: alert.event }),
      el("span", { text: alert.severity }),
    ]),
    el("span", { class: "detail", text: alert.timing || alert.headline }),
    alert.expanded ? el("span", { class: "alert-body", text: [alert.headline, alert.description, alert.instruction, alert.sender].filter(Boolean).join("\n\n") }) : null,
  ]);
}

function renderHour(hour) {
  const detail = [hour.condition, hour.wind].filter(Boolean).join(" · ");
  return el("article", { class: "hour", title: detail }, [
    el("div", { class: "when", text: hour.time }),
    el("div", { class: "hour-main" }, [
      iconSpan(weatherIcon(hour.icon), `icon ${hour.tone}`),
      el("div", { class: "reading", text: hour.temp }),
      el("div", { class: `sub pop ${hour.popLevel}`, text: hour.pop }),
    ]),
    hour.wind ? el("div", { class: "sub wind", text: hour.wind }) : null,
  ]);
}

function renderDay(day) {
  return el("button", {
    class: "forecast-day",
    type: "button",
    "aria-expanded": day.expanded ? "true" : "false",
    onclick: () => {
      if (expandedDays.has(day.id)) expandedDays.delete(day.id);
      else expandedDays.add(day.id);
      paint();
    },
  }, [
    el("span", { class: "day-main" }, [
      el("span", { class: "day-name", text: day.name }),
      iconSpan(weatherIcon(day.icon), `day-icon icon ${day.tone}`),
      el("span", { class: `pop ${day.popLevel}`, text: day.pop }),
      el("span", { class: "temps" }, [
        el("span", { class: "lo", text: day.low === "—" ? "" : day.low }),
        el("span", { class: "track", title: day.condition }, [
          el("i", { style: `left:${day.barLeft}%;width:${day.barWidth}%` }),
        ]),
        el("span", { class: "hi", text: day.high === "—" ? "" : day.high }),
      ]),
    ]),
    day.expanded ? el("span", { class: "day-summary", text: day.summary }) : null,
  ]);
}

function renderSetup(model) {
  const idInput = el("input", { id: "station-id", placeholder: "KCTGUILF56", autocomplete: "off", spellcheck: "false" });
  const labelInput = el("input", { id: "station-label", placeholder: "Front yard", autocomplete: "off" });
  const keyInput = el("input", { id: "api-key", type: "password", placeholder: "Optional", autocomplete: "off" });
  const error = el("p", { class: "form-error" });
  return el("form", {
    class: "setup",
    onsubmit: async (event) => {
      event.preventDefault();
      const id = normalizeStationId(idInput.value);
      if (!id) {
        error.textContent = "Enter a station ID such as KCTGUILF56.";
        return;
      }
      const settings = normalizeSettings({
        stations: [{ id, label: labelInput.value || id }],
        activeStationId: id,
        apiKey: keyInput.value,
        units: model.units,
        theme: model.theme,
        popupWidth: model.popupWidth,
      });
      if (!globalThis.chrome?.storage?.local) return;
      await chrome.storage.local.set({ settings });
      await requestRefresh();
    },
  }, [
    el("div", { class: "temp-bar", style: "background:#0f6e62" }),
    el("h1", { text: "Add your station" }),
    el("p", { text: "PWS Forecast reads a Weather Underground personal weather station, then loads a local hourly and 7-day forecast." }),
    el("label", { class: "field" }, [el("span", { text: "Station ID" }), idInput]),
    el("label", { class: "field" }, [el("span", { text: "Name" }), labelInput]),
    el("label", { class: "field" }, [
      el("span", { text: "Weather Underground API key" }),
      keyInput,
    ]),
    el("p", {}, [
      "Leave the key blank to try the public station page. ",
      el("a", { href: model.apiKeysUrl, target: "_blank", rel: "noopener noreferrer", text: "Get a free key" }),
      " if the page doesn't share readings.",
    ]),
    error,
    el("div", { class: "row" }, [
      el("button", { class: "primary", type: "submit", text: "Save station" }),
      el("button", {
        class: "ghost",
        type: "button",
        text: "Use KCTGUILF56",
        onclick: () => {
          idInput.value = DEFAULT_STATION.id;
          labelInput.value = DEFAULT_STATION.label;
        },
      }),
    ]),
  ]);
}

async function switchStation(stationId) {
  const settings = normalizeSettings({ ...state.settings, activeStationId: stationId });
  if (!globalThis.chrome?.storage?.local) {
    state = { ...state, settings };
    paint();
    return;
  }
  await chrome.storage.local.set({ settings });
  await requestRefresh();
}

async function toggleUnits() {
  const settings = normalizeSettings({
    ...state.settings,
    units: state.settings.units === "c" ? "f" : "c",
  });
  if (!globalThis.chrome?.storage?.local) {
    state = { ...state, settings };
    paint();
    return;
  }
  await chrome.storage.local.set({ settings });
  state = { ...state, settings };
  paint();
}
