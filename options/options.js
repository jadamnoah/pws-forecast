import { geocodeQuery } from "../lib/geocode.js";
import { API_KEYS_URL, createDefaultSettings, normalizeSettings, normalizeStationId, stationPageUrl } from "../lib/settings.js";
import { el } from "../shared/dom.js";

if (!globalThis.chrome?.storage?.local) {
  globalThis.chrome = {
    storage: {
      local: {
        async get() {
          return { settings: createDefaultSettings() };
        },
        async set() {},
      },
    },
  };
}

const app = document.querySelector("#app");
let settings = createDefaultSettings();
let statusTimer = 0;
let statusMessage = "Changes save automatically.";

await load();

async function load() {
  const stored = await chrome.storage.local.get("settings");
  settings = normalizeSettings(stored.settings || createDefaultSettings());
  if (!stored.settings) await chrome.storage.local.set({ settings });
  document.documentElement.dataset.theme = settings.theme;
  paint();
}

function paint() {
  app.replaceChildren(
    el("header", { class: "mast" }, [
      el("img", { src: "../icons/icon128.png", alt: "" }),
      el("div", {}, [
        el("h1", { text: "PWS Forecast" }),
        el("p", { class: "lede", text: "Personal weather station readings, with a local forecast beside them." }),
      ]),
    ]),
    card("Stations", [
      el("p", { class: "help", text: "KCTGUILF56 (Noah Weather Station in Guilford, CT) is saved to start. Rename it, remove it, or add more. The selected station is the one on the toolbar badge." }),
      ...settings.stations.map(renderStation),
      el("form", {
        class: "add",
        onsubmit: (event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.id;
          const id = normalizeStationId(input.value);
          if (!id) {
            setStatus("Station IDs look like KCTGUILF56.");
            return;
          }
          if (settings.stations.some((station) => station.id === id)) {
            settings = { ...settings, activeStationId: id };
          } else {
            settings = {
              ...settings,
              stations: [...settings.stations, { id, label: id }],
              activeStationId: id,
            };
          }
          input.value = "";
          save("Station added.");
        },
      }, [
        el("input", { name: "id", type: "text", placeholder: "Add a station ID", autocomplete: "off", spellcheck: "false" }),
        el("button", { type: "submit", text: "Add station" }),
      ]),
    ]),
    card("Weather Underground API key", [
      el("p", { class: "help" }, [
        "Optional. Leave this empty and the extension reads the public station page. If that page doesn't include readings, paste a free key from ",
        el("a", { href: API_KEYS_URL, target: "_blank", rel: "noopener noreferrer", text: "wunderground.com/member/api-keys" }),
        ".",
      ]),
      el("label", { class: "stack" }, [
        "API key",
        el("input", {
          type: "password",
          value: settings.apiKey,
          autocomplete: "off",
          spellcheck: "false",
          onchange: (event) => {
            settings = { ...settings, apiKey: event.target.value.trim() };
            save("API key saved.");
          },
        }),
      ]),
    ]),
    card("Display", [
      el("div", { class: "grid" }, [
        el("label", {}, [
          "Temperature",
          el("select", {
            onchange: (event) => {
              settings = { ...settings, units: event.target.value };
              save("Units saved.");
            },
          }, [
            option("f", "Fahrenheit, mph, inHg, inches", settings.units === "f"),
            option("c", "Celsius, km/h, hPa, millimeters", settings.units === "c"),
          ]),
        ]),
        el("label", {}, [
          "Theme",
          el("select", {
            onchange: (event) => {
              settings = { ...settings, theme: event.target.value };
              document.documentElement.dataset.theme = settings.theme;
              save("Theme saved.");
            },
          }, [
            option("system", "Match the system", settings.theme === "system"),
            option("light", "Light", settings.theme === "light"),
            option("dark", "Dark", settings.theme === "dark"),
          ]),
        ]),
        el("label", {}, [
          "Refresh every (minutes)",
          el("input", {
            type: "number",
            min: "1",
            max: "60",
            value: String(settings.refreshMinutes),
            onchange: (event) => {
              settings = { ...settings, refreshMinutes: Number(event.target.value) };
              save("Refresh interval saved.");
            },
          }),
        ]),
        el("label", {}, [
          `Popup width (${settings.popupWidth}px)`,
          el("input", {
            type: "number",
            min: "340",
            max: "760",
            value: String(settings.popupWidth),
            onchange: (event) => {
              settings = { ...settings, popupWidth: Number(event.target.value) };
              save("Popup width saved.");
            },
          }),
        ]),
        el("label", { class: "check full" }, [
          el("input", {
            type: "checkbox",
            checked: settings.badgeDecimals,
            onchange: (event) => {
              settings = { ...settings, badgeDecimals: event.target.checked };
              save("Badge updated.");
            },
          }),
          "Show a decimal in the toolbar badge when it fits",
        ]),
      ]),
    ]),
    card("Forecast location", [
      el("p", { class: "help", text: "The forecast uses the station coordinates unless you override them. Station readings always come from the selected PWS." }),
      el("label", { class: "choice" }, [
        el("input", {
          type: "radio",
          name: "loc",
          checked: !settings.locationOverride,
          onchange: () => {
            settings = { ...settings, locationOverride: null };
            save("Using the station location.");
          },
        }),
        "Use the station latitude and longitude",
      ]),
      el("label", { class: "choice" }, [
        el("input", {
          type: "radio",
          name: "loc",
          checked: Boolean(settings.locationOverride),
          onchange: () => {
            if (!settings.locationOverride) {
              settings = { ...settings, locationOverride: { lat: 41.285, lon: -72.73, label: "Guilford, CT" } };
              save("Forecast location overridden.");
            }
          },
        }),
        "Use a different forecast location",
      ]),
      settings.locationOverride ? renderOverride() : null,
    ]),
    el("p", { class: "status", id: "status", "aria-live": "polite", text: statusMessage }),
  );
}

function renderStation(station) {
  return el("div", { class: "station" }, [
    el("input", {
      type: "radio",
      name: "active",
      checked: station.id === settings.activeStationId,
      "aria-label": `Use ${station.id}`,
      onchange: () => {
        settings = { ...settings, activeStationId: station.id };
        save(`${station.label} selected.`);
      },
    }),
    el("input", {
      type: "text",
      value: station.label,
      "aria-label": `Name for ${station.id}`,
      onchange: (event) => {
        settings = {
          ...settings,
          stations: settings.stations.map((item) => item.id === station.id ? { ...item, label: event.target.value } : item),
        };
        save("Station name saved.");
      },
    }),
    el("a", { class: "id", href: stationPageUrl(station.id), target: "_blank", rel: "noopener noreferrer", text: station.id }),
    el("button", {
      type: "button",
      class: "danger",
      text: "Remove",
      onclick: () => {
        if (!confirm(`Remove ${station.label || station.id}?`)) return;
        settings = {
          ...settings,
          stations: settings.stations.filter((item) => item.id !== station.id),
        };
        if (!settings.stations.some((item) => item.id === settings.activeStationId)) {
          settings.activeStationId = settings.stations[0]?.id || null;
        }
        save("Station removed.");
      },
    }),
  ]);
}

function renderOverride() {
  const override = settings.locationOverride;
  const results = el("div", { class: "results" });
  return el("div", {}, [
    el("div", { class: "grid" }, [
      el("label", {}, [
        "Latitude",
        el("input", {
          type: "number",
          step: "0.0001",
          value: String(override.lat),
          onchange: (event) => updateOverride({ lat: Number(event.target.value) }),
        }),
      ]),
      el("label", {}, [
        "Longitude",
        el("input", {
          type: "number",
          step: "0.0001",
          value: String(override.lon),
          onchange: (event) => updateOverride({ lon: Number(event.target.value) }),
        }),
      ]),
    ]),
    el("form", {
      class: "add",
      onsubmit: async (event) => {
        event.preventDefault();
        const query = event.currentTarget.elements.query.value;
        results.replaceChildren(el("p", { class: "help", text: "Searching…" }));
        try {
          const places = await geocodeQuery(query);
          results.replaceChildren(...(places.length
            ? places.map((place) => el("button", {
              type: "button",
              text: place.label,
              onclick: () => updateOverride({ lat: place.lat, lon: place.lon, label: place.label }),
            }))
            : [el("p", { class: "help", text: "No matches." })]));
        } catch (error) {
          results.replaceChildren(el("p", { class: "help", text: error.message }));
        }
      },
    }, [
      el("input", { name: "query", type: "text", placeholder: "City or ZIP, such as Guilford or 06437" }),
      el("button", { type: "submit", text: "Search" }),
    ]),
    results,
  ]);
}

function updateOverride(patch) {
  settings = {
    ...settings,
    locationOverride: { ...settings.locationOverride, ...patch },
  };
  save("Forecast location saved.");
}

function card(title, children) {
  return el("section", { class: "card" }, [el("h2", { text: title }), ...children]);
}

function option(value, text, selected) {
  return el("option", { value, text, selected: selected ? "selected" : null });
}

async function save(message) {
  settings = normalizeSettings(settings);
  await chrome.storage.local.set({ settings });
  statusMessage = message;
  paint();
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusMessage = "Changes save automatically.";
    const live = document.querySelector("#status");
    if (live) live.textContent = statusMessage;
  }, 2400);
}

function setStatus(message) {
  statusMessage = message;
  const node = document.querySelector("#status");
  if (node) node.textContent = message;
}
