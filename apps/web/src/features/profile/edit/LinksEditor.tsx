import { limits } from '@ayoungvest/shared/limits';
import { PlusIcon, XIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// Profile links (PP1.3-S13, PRF-01): up to 10 rows of name and web address. `errors` holds a
// message per field key (`3.url`), checked with the shared schema before saving. `hideLegend`
// keeps the group name for screen readers only, where a heading already says "Links" (D-318).

export type ProfileLink = { label: string; url: string };
/** A row being edited; `key` keeps React rows stable while rows are removed. */
export type LinkRow = ProfileLink & { key: string };
const p = limits.profile.links;
const FIELDS: readonly { key: keyof ProfileLink; max: number; type: string }[] = [
  { key: 'label', max: p.labelMax, type: 'text' },
  { key: 'url', max: p.urlMax, type: 'url' },
];
let nextKey = 0;
export const toRow = (link: ProfileLink): LinkRow => ({ ...link, key: String(nextKey++) });

export function LinksEditor({
  value,
  onChange,
  errors,
  hideLegend = false,
}: {
  value: LinkRow[];
  onChange: (links: LinkRow[]) => void;
  errors: Record<string, string>;
  hideLegend?: boolean;
}) {
  const { t } = useTranslation(['profile']);
  const set = (index: number, patch: Partial<ProfileLink>) =>
    onChange(value.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  const full = value.length >= p.max;

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className={hideLegend ? 'sr-only' : 'mb-2 text-sm font-medium'}>
        {t('profile:page.links')}
      </legend>
      {value.map((link, index) => {
        const id = `link-${index}`;
        const labels = { label: t('profile:edit.linkLabel'), url: t('profile:edit.linkUrl') };
        return (
          <div key={link.key} className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row">
            {FIELDS.map((field) => {
              const error = errors[`${index}.${field.key}`];
              return (
                <div key={field.key} className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor={`${id}-${field.key}`}>{labels[field.key]}</Label>
                  <Input
                    id={`${id}-${field.key}`}
                    type={field.type}
                    value={link[field.key]}
                    maxLength={field.max}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-${field.key}-error` : undefined}
                    onChange={(event) => set(index, { [field.key]: event.target.value })}
                  />
                  {error && (
                    <p id={`${id}-${field.key}-error`} className="text-sm text-destructive">
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="self-end"
              aria-label={t('profile:edit.removeLink', { number: index + 1 })}
              onClick={() => onChange(value.filter((_, i) => i !== index))}
            >
              <XIcon aria-hidden />
            </Button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={full}
          onClick={() => onChange([...value, toRow({ label: '', url: '' })])}
        >
          <PlusIcon aria-hidden />
          {t('profile:edit.addLink')}
        </Button>
        {full && (
          <p className="text-sm text-muted-foreground">
            {t('profile:edit.errors.limit', { count: p.max })}
          </p>
        )}
      </div>
    </fieldset>
  );
}
