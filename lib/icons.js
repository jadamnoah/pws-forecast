const ICONS = {
  "clear-day": `
    <circle cx="12" cy="12" r="4.1" fill="currentColor"/>
    <g stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
      <path d="M12 2.4v2.3M12 19.3v2.3M2.4 12h2.3M19.3 12h2.3"/>
      <path d="M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6"/>
    </g>`,
  "clear-night": `<path fill="currentColor" d="M15.2 3.4a7.2 7.2 0 1 0 5.2 12.2A6.1 6.1 0 0 1 15.2 3.4z"/>`,
  "partly-day": `
    <circle cx="8.2" cy="8" r="2.7" fill="currentColor"/>
    <g stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
      <path d="M8.2 2.8v1.4M8.2 12v1.3M3.2 8h1.4M12 8h1.3M4.7 4.5l1 1M11.7 11.5l.8.8M11.7 4.5l-1 1M5.7 11.5l-.8.8"/>
    </g>
    <path fill="currentColor" d="M8.2 18.6h8.6a3.2 3.2 0 0 0 .3-6.4 4.3 4.3 0 0 0-8.2-1 3 3 0 0 0-.7 7.4z"/>`,
  "partly-night": `
    <path fill="currentColor" d="M8.4 3.2a4.4 4.4 0 0 0 3.4 7.2A4.6 4.6 0 1 1 8.4 3.2z"/>
    <path fill="currentColor" d="M8.2 18.6h8.6a3.2 3.2 0 0 0 .3-6.4 4.3 4.3 0 0 0-8.2-1 3 3 0 0 0-.7 7.4z"/>`,
  cloudy: `<path fill="currentColor" d="M7.1 18.2h9.4a3.6 3.6 0 0 0 .4-7.2 5 5 0 0 0-9.6-1.3 3.4 3.4 0 0 0-.2 8.5z"/>`,
  fog: `
    <path fill="currentColor" d="M7.4 12.2h8.8a3 3 0 0 0 .3-6 4.2 4.2 0 0 0-8-1.1 2.8 2.8 0 0 0-1.1 7.1z"/>
    <g stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
      <path d="M5 15.4h14M6.5 18h11"/>
    </g>`,
  drizzle: `
    <path fill="currentColor" d="M7.3 13.2h8.7a3 3 0 0 0 .2-6 4.2 4.2 0 0 0-8-1 2.8 2.8 0 0 0-.9 7z"/>
    <g stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M9 16.2v1.8M12 16.8v1.8M15 16.2v1.8"/></g>`,
  rain: `
    <path fill="currentColor" d="M7.2 12.6h9a3.1 3.1 0 0 0 .3-6.2 4.4 4.4 0 0 0-8.4-1.1 2.9 2.9 0 0 0-.9 7.3z"/>
    <g stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8.6 15.4l-1 3.2M12 15.6l-1 3.2M15.4 15.4l-1 3.2"/></g>`,
  snow: `
    <path fill="currentColor" d="M7.2 12.4h9a3.1 3.1 0 0 0 .3-6.2 4.4 4.4 0 0 0-8.4-1.1 2.9 2.9 0 0 0-.9 7.3z"/>
    <g fill="currentColor"><circle cx="8.7" cy="16.6" r="1"/><circle cx="12" cy="18.4" r="1"/><circle cx="15.3" cy="16.6" r="1"/></g>`,
  sleet: `
    <path fill="currentColor" d="M7.2 12.4h9a3.1 3.1 0 0 0 .3-6.2 4.4 4.4 0 0 0-8.4-1.1 2.9 2.9 0 0 0-.9 7.3z"/>
    <g stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8.5 15.5l-1 2.4"/></g>
    <g fill="currentColor"><circle cx="12" cy="17.4" r="1"/><circle cx="15.2" cy="16.2" r="1"/></g>`,
  thunder: `
    <path fill="currentColor" d="M7.4 12.2h8.6a3 3 0 0 0 .3-6 4.3 4.3 0 0 0-8.2-1.1 2.8 2.8 0 0 0-.7 7.1z"/>
    <path fill="currentColor" d="M11.6 12.4h-2.2l2.8 4.2h-1.6l3.4 5-1-4.4h2.2z"/>`,
  wind: `
    <g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
      <path d="M4 8h10.2a2.2 2.2 0 1 0-2.2-2.2"/>
      <path d="M4 12h13a2.4 2.4 0 1 1-2.4 2.4"/>
      <path d="M4 16h7.2a1.8 1.8 0 1 1-1.8 1.8"/>
    </g>`,
  unknown: `
    <circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2.2"/>
    <path d="M9.4 9.6a2.6 2.6 0 1 1 3.4 2.5c-.7.3-1.2.8-1.2 1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="11.6" cy="16.6" r=".9" fill="currentColor"/>`,
};

export function weatherIcon(name) {
  const body = ICONS[name] || ICONS.unknown;
  return `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${body}</svg>`;
}

export const refreshIcon = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.2-5.5"/><path d="M20 4v5h-5"/></svg>`;

export const gearIcon = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6"/></svg>`;
