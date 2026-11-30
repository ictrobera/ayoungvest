// Reporting days (PP1.13-S01a; ADM-02; A-5, D-559): timestamps are stored in UTC and turned into
// calendar days in REPORTING_TZ (default Africa/Addis_Ababa) in application code, so the zone can
// change without changing the data.

const formats = new Map<string, Intl.DateTimeFormat>();

/** The "YYYY-MM-DD" calendar day of `at` in time zone `tz`. */
export function reportingDay(at: Date, tz: string): string {
  let format = formats.get(tz);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formats.set(tz, format);
  }
  return format.format(at);
}
