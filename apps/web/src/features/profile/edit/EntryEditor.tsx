import { ENTRY_TYPES, type EntryType, type Profile } from '@ayoungvest/shared';
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deleteEntry, reorderEntries } from '../api';
import { useEntryMutation } from '../hooks';

import { EditSection } from './EditSection';
import { entriesOf, entryTitle, type Entry } from './entry-fields';
import { EntryForm } from './EntryForm';

import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { showToast } from '@/shared/ui/toast';

// One entry list in edit mode (PP1.3-S14, PRF-02, ACC-A-01, D-271): add, edit, delete (after a
// confirmation naming the entry) and reorder with Move up / Move down, which work by keyboard,
// mouse and touch; each move is announced. The new order is saved at once (PUT …/order).

const HEADINGS: Record<EntryType, string> = {
  experiences: 'profile:page.experience',
  educations: 'profile:page.education',
  publications: 'profile:page.publications',
};

/** `edit: null` adds a new entry. */
type Dialogs = { edit: Entry | null } | { remove: Entry } | null;

export function EntryEditor({ type, profile }: { type: EntryType; profile: Profile }) {
  const { t } = useTranslation(['profile', 'common', 'errors']);
  const stored = entriesOf(profile, type);
  // While a move is saving, show the new order.
  const [order, setOrder] = useState<string[] | null>(null);
  const entries = order
    ? order.map((id) => stored.find((e) => e.id === id)).filter((e): e is Entry => !!e)
    : stored;
  const [open, setOpen] = useState<Dialogs>(null);
  const [announcement, setAnnouncement] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const reorder = useEntryMutation((ids: string[]) => reorderEntries(type, ids));
  const remove = useEntryMutation((id: string) => deleteEntry(type, id));
  const full = stored.length >= ENTRY_TYPES[type].max;

  const failed = (error: unknown) => {
    const { key, values } = errorMessage(error);
    setProblem(t(key, values ?? {}));
  };
  const move = (index: number, by: -1 | 1) => {
    const ids = entries.map((e) => e.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id!);
    setOrder(ids);
    setProblem(null);
    const title = entryTitle(type, entries[index]!);
    setAnnouncement(
      t('profile:entry.moved', { title, position: index + by + 1, total: ids.length }),
    );
    reorder.mutate(ids, { onError: failed, onSettled: () => setOrder(null) });
  };
  const confirmDelete = async (entry: Entry) => {
    try {
      await remove.mutateAsync(entry.id);
      setOpen(null);
      showToast((toast) => toast.success(t('profile:entry.deleted')));
    } catch (error) {
      setOpen(null);
      failed(error);
    }
  };

  return (
    <EditSection title={t(HEADINGS[type])}>
      {entries.length > 0 && (
        <ol className="flex flex-col gap-3">
          {entries.map((entry, index) => {
            const title = entryTitle(type, entry);
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-2 rounded-md border p-3"
              >
                {/* On phones the title has its own row above the buttons. */}
                <span className="w-full min-w-0 font-medium break-words sm:w-auto sm:flex-1">
                  {title}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('profile:entry.moveUp', { title })}
                  disabled={index === 0 || reorder.isPending}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUpIcon aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('profile:entry.moveDown', { title })}
                  disabled={index === entries.length - 1 || reorder.isPending}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDownIcon aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={t('profile:entry.edit', { title })}
                  onClick={() => setOpen({ edit: entry })}
                >
                  <PencilIcon aria-hidden />
                  {t('common:actions.edit')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={t('profile:entry.delete', { title })}
                  onClick={() => setOpen({ remove: entry })}
                >
                  <Trash2Icon aria-hidden />
                  {t('common:actions.delete')}
                </Button>
              </li>
            );
          })}
        </ol>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={full}
          onClick={() => setOpen({ edit: null })}
        >
          <PlusIcon aria-hidden />
          {t(`profile:entry.add.${type}`)}
        </Button>
        {full && (
          <p className="text-sm text-muted-foreground">
            {t('profile:edit.errors.limit', { count: ENTRY_TYPES[type].max })}
          </p>
        )}
      </div>

      {open && 'edit' in open && (
        <EntryForm
          type={type}
          entry={open.edit ?? undefined}
          title={
            open.edit === null
              ? t(`profile:entry.add.${type}`)
              : t('profile:entry.edit', { title: entryTitle(type, open.edit) })
          }
          onClose={() => setOpen(null)}
        />
      )}
      {open && 'remove' in open && (
        <Dialog open onOpenChange={(next) => !next && setOpen(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('profile:entry.deleteTitle')}</DialogTitle>
              <DialogDescription>
                {t('profile:entry.deleteText', { title: entryTitle(type, open.remove) })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(null)}>
                {t('common:actions.cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => void confirmDelete(open.remove)}
              >
                {t('profile:entry.deleteConfirm')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </EditSection>
  );
}
