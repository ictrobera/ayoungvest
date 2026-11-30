import type { DeletionPreviewDto } from '@ayoungvest/shared';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/shared/lib/useFormat';
import { Checkbox } from '@/shared/ui/checkbox';
import { Label } from '@/shared/ui/label';

// The person's updates in shared projects (PP1.12-S06a; D-d): each stays as "Former member" unless
// chosen here; "Delete all my project updates" chooses every one.

type Update = DeletionPreviewDto['updates'][number];

export function UpdatesPicker({
  updates,
  chosen,
  onChange,
}: {
  updates: Update[];
  chosen: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
}) {
  const { t } = useTranslation('privacy');
  const { formatDate } = useFormat();
  const allId = useId();
  const all = updates.length > 0 && updates.every((u) => chosen.has(u.id));
  const toggle = (id: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={allId}
          checked={all}
          onCheckedChange={(on) =>
            onChange(on === true ? new Set(updates.map((u) => u.id)) : new Set())
          }
        />
        <Label htmlFor={allId} className="font-medium">
          {t('deleteAccount.updatesAll')}
        </Label>
      </div>
      <ul className="flex flex-col divide-y rounded-md border">
        {updates.map((u) => (
          <li key={u.id} className="flex items-start gap-3 px-4 py-3">
            <Checkbox
              id={`${allId}-${u.id}`}
              checked={chosen.has(u.id)}
              onCheckedChange={(on) => toggle(u.id, on === true)}
              className="mt-1"
            />
            <Label htmlFor={`${allId}-${u.id}`} className="flex min-w-0 flex-col gap-1 font-normal">
              <span className="font-medium break-words">{u.projectTitle}</span>
              <span className="break-words text-muted-foreground">{u.excerpt}</span>
              <time dateTime={u.createdAt} className="text-sm text-muted-foreground">
                {formatDate(new Date(u.createdAt))}
              </time>
            </Label>
          </li>
        ))}
      </ul>
    </div>
  );
}
