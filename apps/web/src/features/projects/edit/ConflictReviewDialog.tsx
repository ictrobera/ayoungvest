import { limits } from '@ayoungvest/shared/limits';
import { useState } from 'react';
import type { FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

// Conflict review (PP1.6-S11, your conflict decision, D-295 A-3): someone else saved this section
// first. Only the fields that differ are shown, yours and the saved one side by side. "Keep mine"
// saves yours over the new version, "Keep saved version" replaces the form, and "Copy my version"
// puts yours on the clipboard. Nothing is overwritten until the person chooses.

export type Conflict<T> = { theirs: T; version: number };
const MINE = 'mine';
const THEIRS = 'theirs';

const VOCAB: Record<string, string> = {
  type: 'projectTypes',
  stage: 'projectStages',
  primarySector: 'sectors',
  extraSectors: 'sectors',
  supportNeeded: 'supportNeeded',
  impactTags: 'impactTags',
};
/** Labels already in use elsewhere for these fields. */
const LABEL_KEYS: Record<string, string> = {
  countryCode: 'onboarding:steps.location.country',
  city: 'profile:edit.city',
  links: 'profile:page.links',
};

/** The "up to" numbers in some labels. */
const COUNTS: Record<string, number> = {
  extraSectors: limits.project.extraSectorsMax,
  impactTags: limits.project.impactTagsMax,
};

function useDescribe() {
  const { t } = useTranslation(['projects', 'vocab', 'onboarding', 'profile']);
  const names = useDisplayNames();
  const label = (field: string) =>
    t(LABEL_KEYS[field] ?? `projects:form.${field}`, { count: COUNTS[field] ?? 0 });
  const text = (field: string, value: unknown): string => {
    if (Array.isArray(value)) {
      return value
        .map((item: unknown) =>
          typeof item === 'object' && item
            ? `${(item as { label: string }).label} (${(item as { url: string }).url})`
            : text(field, item),
        )
        .join(', ');
    }
    if (value === null || value === undefined || value === '') return '—';
    if (field === 'countryCode') return names.country(String(value));
    const vocab = VOCAB[field];
    return vocab ? t(`vocab:${vocab}.${String(value)}`) : String(value);
  };
  return { label, text };
}

export function ConflictReviewDialog<T extends FieldValues>({
  conflict,
  mine,
  onResolve,
}: {
  conflict: Conflict<T>;
  mine: T;
  onResolve: (choice: 'mine' | 'theirs') => void;
}) {
  const { t } = useTranslation(['projects']);
  const { label, text } = useDescribe();
  const [copied, setCopied] = useState(false);
  const fields = Object.keys(mine).filter(
    (field) => JSON.stringify(mine[field]) !== JSON.stringify(conflict.theirs[field]),
  );
  const copy = async () => {
    const lines = fields.map((field) => `${label(field)}: ${text(field, mine[field])}`);
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
  };

  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t('projects:conflict.title')}</DialogTitle>
          <DialogDescription>{t('projects:conflict.text')}</DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col gap-4">
          {fields.map((field) => (
            <div key={field} className="flex flex-col gap-2">
              <dt className="text-sm font-medium">{label(field)}</dt>
              <dd className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-md border p-2 text-sm">
                  <p className="text-xs text-muted-foreground">{t('projects:conflict.mine')}</p>
                  <p className="break-words whitespace-pre-wrap">{text(field, mine[field])}</p>
                </div>
                <div className="rounded-md border p-2 text-sm">
                  <p className="text-xs text-muted-foreground">{t('projects:conflict.theirs')}</p>
                  <p className="break-words whitespace-pre-wrap">
                    {text(field, conflict.theirs[field])}
                  </p>
                </div>
              </dd>
            </div>
          ))}
        </dl>
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
          {copied ? t('projects:conflict.copied') : null}
        </p>
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => void copy()}>
            {t('projects:conflict.copy')}
          </Button>
          <Button variant="outline" onClick={() => onResolve(THEIRS)}>
            {t('projects:conflict.keepTheirs')}
          </Button>
          <Button onClick={() => onResolve(MINE)}>{t('projects:conflict.keepMine')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
