import { badgeForReading } from "../lib/badge.js";
import { performRefresh } from "../lib/refresh.js";
import { activeStation, createDefaultSettings, normalizeSettings } from "../lib/settings.js";
import { buildViewModel } from "../lib/view-model.js";

const ALARM = "pws-refresh";
let inFlight = null;
let queued = false;
let writing = false;

chrome.runtime.onInstalled.addListener(() => {
  startup("install");
});

chrome.runtime.onStartup.addListener(() => {
  startup("startup");
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) refresh("alarm");
});

chrome.idle.onStateChanged.addListener(async (idleState) => {
  if (idleState !== "active") return;
  const { settings, cache } = await readState();
  const age = Date.now() - (cache?.attemptedAt || cache?.fetchedAt || 0);
  if (age >= settings.refreshMinutes * 60 * 1000) refresh("idle");
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || writing || !changes.settings) return;
  const settings = normalizeSettings(changes.settings.newValue);
  ensureAlarm(settings.refreshMinutes);
  refresh("settings");
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "refresh") {
    refresh("manual")
      .then((cache) => sendResponse({ ok: true, cache }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === "get-state") {
    readState().then(({ settings, cache }) => sendResponse({ settings, cache }));
    return true;
  }
  return false;
});

init();

async function init() {
  await ensureDefaults();
  const { settings, cache } = await readState();
  await ensureAlarm(settings.refreshMinutes);
  if (cache) await applyBadge(cache, settings);
}

async function startup(reason) {
  await ensureDefaults();
  const { settings } = await readState();
  await ensureAlarm(settings.refreshMinutes);
  await refresh(reason);
}

function refresh(reason) {
  if (inFlight) {
    queued = true;
    return inFlight;
  }
  inFlight = actuallyRefresh(reason).finally(async () => {
    inFlight = null;
    if (queued) {
      queued = false;
      await refresh("queued");
    }
  });
  return inFlight;
}

async function actuallyRefresh() {
  const state = await readState();
  let result;
  try {
    result = await performRefresh({
      settings: state.settings,
      dashboardKey: state.dashboardKey,
      previousCache: state.cache,
      now: Date.now(),
    });
  } catch (error) {
    result = {
      cache: {
        ...(state.cache || {}),
        version: 1,
        attemptedAt: Date.now(),
        stationId: activeStation(state.settings)?.id || null,
        error: { code: "internal", needsApiKey: false, message: error.message || "Refresh failed." },
        stale: Boolean(state.cache?.observation),
      },
      dashboardKey: state.dashboardKey,
      learnedLabel: null,
    };
  }

  const latest = await readState();
  const updates = { cache: result.cache };
  if (result.dashboardKey?.value) {
    updates.dashboardKey = { value: result.dashboardKey.value, fetchedAt: result.dashboardKey.fetchedAt };
  }
  let settings = latest.settings;
  if (result.learnedLabel) {
    settings = {
      ...latest.settings,
      stations: latest.settings.stations.map((station) => (
        station.id === result.cache.stationId && (!station.label || station.label.toUpperCase() === station.id)
          ? { ...station, label: result.learnedLabel }
          : station
      )),
    };
    updates.settings = settings;
  }
  writing = true;
  try {
    await chrome.storage.local.set(updates);
  } finally {
    writing = false;
  }
  await applyBadge(result.cache, settings);
  return result.cache;
}

async function applyBadge(cache, settings) {
  const reading = cache?.stationId === settings.activeStationId ? cache.observation : null;
  const badge = badgeForReading({
    tempC: reading?.tempC,
    units: settings.units,
    decimals: settings.badgeDecimals,
  });
  const model = buildViewModel({ settings, cache, now: Date.now() });
  try {
    await chrome.action.setBadgeText({ text: badge.text });
    await chrome.action.setBadgeBackgroundColor({ color: badge.color });
    if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: badge.textColor });
    await chrome.action.setTitle({ title: model.tooltip || "PWS Forecast" });
  } catch {
    // Badge updates are best-effort; the popup still has the reading.
  }
}

async function ensureDefaults() {
  const stored = await chrome.storage.local.get("settings");
  if (!stored.settings) await chrome.storage.local.set({ settings: createDefaultSettings() });
}

async function ensureAlarm(minutes) {
  const existing = await chrome.alarms.get(ALARM);
  if (!existing || Number(existing.periodInMinutes) !== minutes) {
    await chrome.alarms.create(ALARM, { periodInMinutes: minutes, delayInMinutes: minutes });
  }
}

async function readState() {
  const stored = await chrome.storage.local.get(["settings", "cache", "dashboardKey"]);
  return {
    settings: normalizeSettings(stored.settings),
    cache: stored.cache || null,
    dashboardKey: stored.dashboardKey || null,
  };
}
