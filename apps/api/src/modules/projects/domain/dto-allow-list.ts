// No badges and no investment features (PP1.6-S02, PRJ-14, PRJ-15, C-4): project answers must
// never carry keys like these. A test runs every project DTO through `forbiddenKeys`.

const FORBIDDEN = [
  /verified/i,
  /badge/i,
  /recommended/i,
  /price/i,
  /valuation/i,
  /^share(s|Offer|Price)?$/i,
  /equity/i,
  /^invest/i,
];

/** The forbidden keys found anywhere in `value` (nested objects and arrays included). */
export function forbiddenKeys(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((item, i) => forbiddenKeys(item, `${path}[${i}]`));
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, nested]) => [
    ...(FORBIDDEN.some((pattern) => pattern.test(key)) ? [`${path}${key}`] : []),
    ...forbiddenKeys(nested, `${path}${key}.`),
  ]);
}
