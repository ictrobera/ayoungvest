import type { EntryType, Profile } from '@ayoungvest/shared';

// The fields of each entry form (PP1.3-S14, PRF-02), in order. Labels are
// `profile:entry.<type>.<name>`; the shared schemas check the values (ENTRY_TYPES).

export type FieldKind = 'text' | 'textarea' | 'country' | 'month' | 'current' | 'kind' | 'year';
/** `required`: an empty month is sent as "" so the schema names the problem. */
export type FieldSpec = {
  name: string;
  kind: FieldKind;
  options?: readonly string[];
  required?: boolean;
};
export type Entry = { id: string } & Record<string, unknown>;

export const ENTRY_FIELDS: Record<EntryType, readonly FieldSpec[]> = {
  experiences: [
    { name: 'title', kind: 'text' },
    { name: 'organization', kind: 'text' },
    { name: 'countryCode', kind: 'country' },
    { name: 'startDate', kind: 'month', required: true },
    { name: 'isCurrent', kind: 'current' },
    { name: 'endDate', kind: 'month' },
    { name: 'description', kind: 'textarea' },
  ],
  educations: [
    { name: 'kind', kind: 'kind', options: ['education', 'training'] },
    { name: 'institution', kind: 'text' },
    { name: 'qualification', kind: 'text' },
    { name: 'field', kind: 'text' },
    { name: 'startDate', kind: 'month' },
    { name: 'endDate', kind: 'month' },
    { name: 'description', kind: 'textarea' },
  ],
  publications: [
    { name: 'kind', kind: 'kind', options: ['research', 'publication'] },
    { name: 'title', kind: 'text' },
    { name: 'venue', kind: 'text' },
    { name: 'year', kind: 'year' },
    { name: 'url', kind: 'text' },
    { name: 'description', kind: 'textarea' },
  ],
};

export const ENTRY_TYPE_LIST = Object.keys(ENTRY_FIELDS) as EntryType[];

/** The entries of one list, as stored. */
export const entriesOf = (profile: Profile, type: EntryType) => profile[type] as Entry[];

/** The line that names an entry in the list, buttons and announcements. */
export function entryTitle(type: EntryType, entry: Record<string, unknown>): string {
  const name = type === 'educations' ? entry.qualification : entry.title;
  return typeof name === 'string' ? name : '';
}

/** A new entry's form values: text empty, the first kind chosen. */
export function emptyDraft(type: EntryType): Record<string, unknown> {
  return Object.fromEntries(
    ENTRY_FIELDS[type].map((f) => [
      f.name,
      f.kind === 'current' ? false : f.kind === 'kind' ? f.options![0] : null,
    ]),
  );
}

/** Form values → request body: empty text means "not set"; the year is a number. */
export function toBody(type: EntryType, draft: Record<string, unknown>) {
  const body: Record<string, unknown> = {};
  for (const { name, kind, required } of ENTRY_FIELDS[type]) {
    const value = draft[name] ?? null;
    const empty = value === null || value === '';
    if (kind === 'year') body[name] = empty ? null : Number(value);
    else if (name === 'url') body[name] = empty ? null : value;
    else if (kind === 'text' || kind === 'textarea') body[name] = value ?? '';
    else if (kind === 'month' && required) body[name] = value ?? '';
    else body[name] = value;
  }
  if (body.isCurrent === true) body.endDate = null;
  return body;
}
