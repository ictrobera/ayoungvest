// CSP violation reports from browsers (PP1.14-S02, SEC-04, D-595 Q-4), in the two formats they
// send: `application/csp-report` (report-uri) and `application/reports+json` (Reporting API). Only
// what's needed to find the cause is kept: the directive, the blocked origin, the page path and the
// script position. Paths and query strings of blocked URLs, query strings of pages and anything
// else in the report (IPs, cookies, samples of the blocked code) are dropped.

export type Violation = {
  directive: string;
  /** The blocked URL's origin, its scheme (`data`, `blob`), or a keyword (`inline`, `eval`). */
  blocked: string;
  /** The page's path, without the query. */
  page: string;
  /** The script that caused it (origin and path), when the browser says. */
  source?: string;
  line?: number;
  column?: number;
  disposition?: 'enforce' | 'report';
};

/** At most this many violations are taken from one request. */
export const MAX_VIOLATIONS_PER_REQUEST = 10;

const KEYWORDS = new Set([
  'inline',
  'eval',
  'wasm-eval',
  'self',
  'trusted-types-policy',
  'trusted-types-sink',
]);
const MAX_TEXT = 200;

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, MAX_TEXT) : undefined;
const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;

function blockedOf(value: unknown): string {
  const raw = text(value);
  if (!raw) return 'unknown';
  if (KEYWORDS.has(raw)) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'wss:') {
      return url.origin;
    }
    return url.protocol.replace(/:$/, '');
  } catch {
    return 'other';
  }
}

function pathOf(value: unknown): string {
  const raw = text(value);
  if (!raw) return 'unknown';
  try {
    return new URL(raw).pathname;
  } catch {
    return 'unknown';
  }
}

function sourceOf(value: unknown): string | undefined {
  const raw = text(value);
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? `${url.origin}${url.pathname}`
      : url.protocol.replace(/:$/, '');
  } catch {
    return KEYWORDS.has(raw) ? raw : undefined;
  }
}

function violation(fields: {
  directive: unknown;
  blocked: unknown;
  page: unknown;
  source: unknown;
  line: unknown;
  column: unknown;
  disposition: unknown;
}): Violation | null {
  const directive = text(fields.directive)?.split(' ')[0];
  if (!directive) return null;
  const result: Violation = {
    directive,
    blocked: blockedOf(fields.blocked),
    page: pathOf(fields.page),
  };
  const source = sourceOf(fields.source);
  if (source) result.source = source;
  const line = count(fields.line);
  if (line !== undefined) result.line = line;
  const column = count(fields.column);
  if (column !== undefined) result.column = column;
  if (fields.disposition === 'enforce' || fields.disposition === 'report') {
    result.disposition = fields.disposition;
  }
  return result;
}

/** The violations in a report body of either format; anything unrecognised is skipped. */
export function violationsFrom(body: unknown): Violation[] {
  const found: Violation[] = [];
  if (isObject(body) && isObject(body['csp-report'])) {
    const r = body['csp-report'];
    const v = violation({
      directive: r['effective-directive'] ?? r['violated-directive'],
      blocked: r['blocked-uri'],
      page: r['document-uri'],
      source: r['source-file'],
      line: r['line-number'],
      column: r['column-number'],
      disposition: r.disposition,
    });
    if (v) found.push(v);
  } else if (Array.isArray(body)) {
    for (const item of body) {
      if (found.length >= MAX_VIOLATIONS_PER_REQUEST) break;
      if (!isObject(item) || item.type !== 'csp-violation' || !isObject(item.body)) continue;
      const r = item.body;
      const v = violation({
        directive: r.effectiveDirective,
        blocked: r.blockedURL,
        page: r.documentURL ?? item.url,
        source: r.sourceFile,
        line: r.lineNumber,
        column: r.columnNumber,
        disposition: r.disposition,
      });
      if (v) found.push(v);
    }
  }
  return found;
}
