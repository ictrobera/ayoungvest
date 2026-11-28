import { editProjectUpdateSchema, type ProjectUpdateDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { EllipsisIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useUpdateActions } from '../hooks';
import { activeMentions, fromBody, toBody, type Picked } from '../mention-text';

import { ConfirmDialog } from './ConfirmDialog';
import { MentionInput } from './MentionInput';

import { useSession } from '@/features/auth/useSession';
import { useAlsoReport, reportFailed } from '@/features/reports/components/AlsoReport';
import { useReport } from '@/features/reports/components/ReportDialog';
import { errorMessage } from '@/shared/api/error-messages';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { Label } from '@/shared/ui/label';
import { showToast } from '@/shared/ui/toast';

// The menu of a project update (PP1.8-S20, PRJ-08; D-339 A-3, D-349), following the team rules
// (the server checks them again):
// - Edit: owners and admins any update, editors their own while they are editors.
// - Delete: authors their own, also after leaving the team.
// - Remove: owners and admins, on someone else's update; the author is told.
// In the feed the viewer's role is known only for their own updates (`authorRole`).

export type Permission = 'owner' | 'admin' | 'editor' | 'member' | null;
type Open = 'edit' | 'delete' | 'remove' | null;
const EDIT: Open = 'edit';
const DELETE: Open = 'delete';
const REMOVE: Open = 'remove';
const SAVED = 'projects:updates.saved';
const atLeastAdmin = (p: Permission) => p === 'owner' || p === 'admin';

function EditUpdateDialog({ update, onClose }: { update: ProjectUpdateDto; onClose: () => void }) {
  const { t } = useTranslation(['projects', 'feed', 'profile', 'errors', 'common']);
  const { formatNumber } = useFormat();
  const baseId = useId();
  const { edit } = useUpdateActions(update.project.id);
  const [start] = useState(() => fromBody(update.body));
  const [text, setText] = useState(start.text);
  const [picked, setPicked] = useState<Picked[]>(start.picked);
  const [problem, setProblem] = useState<string | null>(null);
  const body = toBody(text, activeMentions(text, picked));
  const save = async () => {
    setProblem(null);
    const checked = editProjectUpdateSchema.safeParse({ body });
    if (!checked.success) {
      const code = checked.error.issues[0]!.message;
      setProblem(t(`profile:edit.errors.${code}`, { defaultValue: t('errors:VALIDATION_FAILED') }));
      return;
    }
    try {
      await edit.mutateAsync({ id: update.id, body: checked.data.body! });
      void showToast((toast) => toast.success(t(SAVED)));
      onClose();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('projects:updates.editTitle')}</DialogTitle>
        </DialogHeader>
        <Label htmlFor={`${baseId}-text`}>{t('projects:updates.label')}</Label>
        <MentionInput
          id={`${baseId}-text`}
          value={text}
          onChange={setText}
          picked={picked}
          onPick={(person) => setPicked((list) => [...list, person])}
          describedBy={`${baseId}-count`}
        />
        <p id={`${baseId}-count`} className="text-sm text-muted-foreground">
          {t('feed:composer.counter', {
            used: formatNumber(body.length),
            max: formatNumber(limits.content.updateMax),
          })}
        </p>
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="button" disabled={edit.isPending} onClick={() => void save()}>
            {t('common:actions.saveChanges')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function UpdateMenu({
  update,
  permission,
  readOnly,
}: {
  update: ProjectUpdateDto;
  /** The viewer's role on the project, when known (the progress log). */
  permission?: Permission | undefined;
  readOnly: boolean;
}) {
  const { t } = useTranslation(['projects', 'common']);
  const viewer = useSession().data?.user?.id;
  const { remove } = useUpdateActions(update.project.id);
  const [open, setOpen] = useState<Open>(null);
  const own = viewer === update.author.id;
  const role: Permission = permission ?? (own ? (update.authorRole as Permission) : null);
  const canEdit = !readOnly && (atLeastAdmin(role) || (own && role === 'editor'));
  const canDelete = !readOnly && own;
  const canRemove = !readOnly && !own && atLeastAdmin(permission ?? null);
  const canReport = !own && !!viewer;
  const report = useReport('project_update', update.id);
  const also = useAlsoReport('project_update', update.id, t('moderation:report.alsoUpdate'));
  if (!canEdit && !canDelete && !canRemove && !canReport) return null;
  const close = () => setOpen(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={t('projects:updates.menu')}>
            <EllipsisIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canEdit && (
            <DropdownMenuItem onSelect={() => setOpen(EDIT)}>
              {t('common:actions.edit')}
            </DropdownMenuItem>
          )}
          {canDelete && (
            <DropdownMenuItem onSelect={() => setOpen(DELETE)}>
              {t('common:actions.delete')}
            </DropdownMenuItem>
          )}
          {canRemove && (
            <DropdownMenuItem onSelect={() => setOpen(REMOVE)}>
              {t('projects:updates.remove')}
            </DropdownMenuItem>
          )}
          {canReport && report.item}
        </DropdownMenuContent>
      </DropdownMenu>
      {open === EDIT && <EditUpdateDialog update={update} onClose={close} />}
      {report.dialog}
      {(open === DELETE || open === REMOVE) && (
        <ConfirmDialog
          title={t(
            open === DELETE ? 'projects:updates.deleteTitle' : 'projects:updates.removeTitle',
          )}
          text={t(open === DELETE ? 'projects:updates.deleteText' : 'projects:updates.removeText')}
          confirm={t(
            open === DELETE ? 'projects:updates.deleteConfirm' : 'projects:updates.removeConfirm',
          )}
          done={t(open === DELETE ? 'projects:updates.deleted' : 'projects:updates.removed')}
          run={async () => {
            // Reported first: a removed update can't be reported any more (D-497); a report
            // error never stops the removal.
            const failed =
              open === REMOVE
                ? await also.send().then(
                    () => null,
                    (e: unknown) => e,
                  )
                : null;
            await remove.mutateAsync(update.id);
            if (failed) reportFailed(failed);
          }}
          onClose={close}
          extra={open === REMOVE && also.field}
          waiting={open === REMOVE && also.incomplete}
        />
      )}
    </>
  );
}
