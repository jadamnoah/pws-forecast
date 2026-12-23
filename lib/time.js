export function formatAge(iso, now = Date.now()) {
  const then = Date.parse(iso || "");
  if (!Number.isFinite(then)) return "Updated time unavailable";
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 45) return "Updated just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `Updated ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours < 24) {
    return remainder ? `Updated ${hours}h ${remainder}m ago` : `Updated ${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  return `Updated ${days}d ago`;
}

export function formatHourLabel(iso) {
  const match = String(iso || "").match(/T(\d{2}):(\d{2})/);
  if (!match) return "";
  let hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${hour} ${suffix}`;
}

export function localDateFromIso(iso) {
  const match = String(iso || "").match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

export function addDays(dateStr, days) {
  const date = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatDayName(dateStr, todayStr) {
  if (!dateStr) return "";
  if (todayStr && dateStr === todayStr) return "Today";
  const tomorrow = todayStr ? addDays(todayStr, 1) : null;
  if (tomorrow && dateStr === tomorrow) return "Tomorrow";
  const date = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getUTCDay()];
}

export function formatAlertWindow(onset, ends) {
  const start = formatShortStamp(onset);
  const end = formatShortStamp(ends);
  if (start && end) return `${start} – ${end}`;
  return start || end || "";
}

function formatShortStamp(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
