// Wall-clock times in the reporting time zone (PP1.13-S05a; D-582 answer 2): the banner editor's
// date-time fields show and take times in that zone; the API stores UTC. Intl only, no library.

const INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function partsIn(date: Date, tz: string): Record<string, string> {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return Object.fromEntries(format.formatToParts(date).map((p) => [p.type, p.value]));
}

/** How far the zone is ahead of UTC at that instant, in milliseconds. */
function offsetMs(date: Date, tz: string): number {
  const p = partsIn(date, tz);
  const wall = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return wall - Math.floor(date.getTime() / 1000) * 1000;
}

/** A UTC instant as the zone's wall clock, for an `<input type="datetime-local">`. */
export function toZonedInput(iso: string, tz: string): string {
  const p = partsIn(new Date(iso), tz);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** The zone's wall clock as a UTC instant (ISO), or null when the field isn't a full time. */
export function fromZonedInput(local: string, tz: string): string | null {
  const m = INPUT.exec(local);
  if (!m) return null;
  const wall = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  // Twice: the offset at the guessed instant can differ around a clock change.
  let at = wall - offsetMs(new Date(wall), tz);
  at = wall - offsetMs(new Date(at), tz);
  return new Date(at).toISOString();
}
