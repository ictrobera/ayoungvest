// A time zone's name in the page's language ("East Africa Time"), or its ID when the browser can't
// name it (PP1.13-S04a; used by the metrics pages and the banner editor).
export function zoneName(tz: string, locale: string): string {
  try {
    const parts = new Intl.DateTimeFormat(locale, { timeZone: tz, timeZoneName: 'long' });
    return parts.formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? tz;
  } catch {
    return tz;
  }
}
