import { limits } from '@ayoungvest/shared/limits';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getJoinStatus, requestToJoin, withdrawJoinRequest } from './api';

import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { ReportMenu } from '@/features/reports/components/ReportMenu';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

// "Request to join" on a project page (PP1.7-S08, PRJ-10, A-9): the button follows the member's
// situation. Pending: withdraw. After a decline: when asking is possible again (local date) and the
// team's note, never who declined. Switched off: "Not accepting requests right now".

/** The team's decline note can be reported during the cooldown (PP1.11-S07b). */
const DECLINE_NOTE = 'join_request_decline_note';

const t7 = limits.team;
const ROLE_HINT = 'join-role-hint';
const ROLE_ERROR = 'join-role-error';

function JoinDialog({
  projectId,
  name,
  onClose,
}: {
  projectId: string;
  name: string;
  onClose: (sent: boolean) => void;
}) {
  const { t } = useTranslation(['projects', 'network', 'common', 'errors', 'profile']);
  const { formatDate } = useFormat();
  const [role, setRole] = useState('');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [roleError, setRoleError] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    if (!role.trim()) return setRoleError(true);
    setBusy(true);
    try {
      await requestToJoin(projectId, { roleTitle: role, message });
      onClose(true);
    } catch (error) {
      const retryAt = isApiError(error) ? error.details?.retryAt : undefined;
      if (isApiError(error) && error.code === 'JOIN_COOLDOWN' && typeof retryAt === 'string') {
        setProblem(t('errors:JOIN_COOLDOWN', { date: formatDate(new Date(retryAt)) }));
      } else {
        const { key, values } = errorMessage(error);
        setProblem(t(key, values ?? {}));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose(false)}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t('projects:join.dialogTitle', { name })}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
          <Label htmlFor="join-role">{t('projects:join.role')}</Label>
          <Input
            id="join-role"
            value={role}
            maxLength={t7.roleTitleMax}
            aria-invalid={roleError || undefined}
            aria-describedby={roleError ? `${ROLE_ERROR} ${ROLE_HINT}` : ROLE_HINT}
            onChange={(event) => {
              setRole(event.target.value);
              setRoleError(false);
            }}
          />
          <p id={ROLE_HINT} className="text-sm text-muted-foreground">
            {t('projects:join.roleHint')}
          </p>
          {roleError && (
            <p id={ROLE_ERROR} className="text-sm text-destructive">
              {t('profile:edit.errors.REQUIRED')}
            </p>
          )}
          <Label htmlFor="join-message">{t('projects:join.message')}</Label>
          <Textarea
            id="join-message"
            rows={4}
            value={message}
            maxLength={t7.joinMessageMax}
            onChange={(event) => setMessage(event.target.value)}
          />
          <p className="text-sm text-muted-foreground">
            {t('projects:form.count', { used: message.length, max: t7.joinMessageMax })}
          </p>
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {t('network:sendRequest')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * `part="action"` is the button (or Withdraw) beside Follow; `part="notice"` is the box below the
 * summary for the wait after a decline (with the team's note), "not accepting" and "full" (D-333).
 */
export function JoinButton({
  projectId,
  name,
  part = 'action',
}: {
  projectId: string;
  name: string;
  part?: 'action' | 'notice';
}) {
  const { t } = useTranslation(['projects', 'network']);
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const status = useQuery({
    queryKey: keys.projects.joinStatus(projectId),
    queryFn: () => getJoinStatus(projectId),
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: keys.projects.joinStatus(projectId) });
  const s = status.data;
  if (!s || s.state === 'member') return null;
  const notice = s.state !== 'pending' && s.state !== 'can_request';
  if ((part === 'notice') !== notice) return null;

  if (s.state === 'pending') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{t('projects:join.pending')}</span>
        <Button
          variant="outline"
          onClick={() => void withdrawJoinRequest(projectId, s.requestId!).then(refresh)}
        >
          {t('network:withdraw')}
        </Button>
      </div>
    );
  }
  if (s.state !== 'can_request') {
    const text =
      s.state === 'cooldown'
        ? t('projects:join.cooldown', { date: formatDate(new Date(s.until!)) })
        : t(s.state === 'team_full' ? 'projects:join.teamFull' : 'projects:join.notAccepting');
    return (
      <div className="flex flex-col gap-1 rounded-md border p-4 text-sm text-muted-foreground">
        <p>{text}</p>
        {s.declineNote && (
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1">{t('projects:join.note', { note: s.declineNote })}</p>
            {s.requestId && <ReportMenu targetType={DECLINE_NOTE} targetId={s.requestId} />}
          </div>
        )}
      </div>
    );
  }
  return (
    <VerifyEmailPrompt>
      <Button onClick={() => setOpen(true)}>{t('projects:join.request')}</Button>
      {open && (
        <JoinDialog
          projectId={projectId}
          name={name}
          onClose={(sent) => {
            setOpen(false);
            if (sent) void refresh();
          }}
        />
      )}
    </VerifyEmailPrompt>
  );
}
