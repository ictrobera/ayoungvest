import type { JoinRequestDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { answerJoinRequest, listJoinRequests } from './api';

import { profilePath } from '@/features/profile/resolve-param';
import { ReportMenu } from '@/features/reports/components/ReportMenu';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

// The team's join requests (PP1.7-S08, PRJ-10, PRJ-11, D-b, A-1): pending ones with their expiry,
// accept within the cap, decline with an optional short note; the 90-day history below.

const NOTE_MAX = limits.team.declineNoteMax;
/** A request's message can be reported by the deciders (PP1.11-S07b). */
const MESSAGE = 'join_request_message';
const NOTE_HINT = 'decline-note-hint';
const LIST: SkeletonVariant = 'list';
const ACCEPT = 'accept';
const STATUSES = ['pending', 'history'] as const;
const DECLINE = 'decline';

function DeclineDialog({
  request,
  onDecline,
  onClose,
}: {
  request: JoinRequestDto;
  onDecline: (note: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation(['projects', 'network', 'common']);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const name = request.member.displayName;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('projects:requests.declineTitle', { name })}</DialogTitle>
          <DialogDescription>{t('projects:requests.declineText', { name })}</DialogDescription>
        </DialogHeader>
        <Label htmlFor="decline-note">{t('projects:requests.note')}</Label>
        <Textarea
          id="decline-note"
          rows={3}
          value={note}
          maxLength={NOTE_MAX}
          aria-describedby={NOTE_HINT}
          onChange={(event) => setNote(event.target.value)}
        />
        <p id={NOTE_HINT} className="text-sm text-muted-foreground">
          {t('projects:requests.noteHint')}{' '}
          {t('projects:form.count', { used: note.length, max: NOTE_MAX })}
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onDecline(note).finally(() => setBusy(false));
            }}
          >
            {t('network:decline')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestRow({ request, projectId }: { request: JoinRequestDto; projectId: string }) {
  const { t } = useTranslation(['projects', 'network', 'errors']);
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  const [declining, setDeclining] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: keys.projects.joinRequestsAll(projectId) });
  const run = async (action: () => Promise<void>) => {
    setProblem(null);
    try {
      await action();
      await refresh();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };
  const pending = request.status === 'pending';
  return (
    <li className="flex flex-col gap-2 rounded-md border p-3">
      <div className="flex items-start gap-3">
        <Avatar className="size-9">
          {request.member.avatarUrl && <AvatarImage src={request.member.avatarUrl} alt="" />}
          <AvatarFallback aria-hidden>
            {request.member.displayName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link to={profilePath(request.member.id)} className="font-medium hover:underline">
            {request.member.displayName}
          </Link>
          <p className="text-sm">{request.roleTitle}</p>
          {request.message && (
            <p className="text-sm break-words whitespace-pre-wrap text-muted-foreground">
              {request.message}
            </p>
          )}
          {request.message && <ReportMenu targetType={MESSAGE} targetId={request.id} />}
          <p className="text-xs text-muted-foreground">
            {pending
              ? t('projects:requests.expires', { date: formatDate(new Date(request.expiresAt)) })
              : t(`projects:requests.status.${request.status}`)}
          </p>
        </div>
      </div>
      {pending && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void run(() => answerJoinRequest(projectId, request.id, ACCEPT))}>
            {t('network:accept')}
          </Button>
          <Button variant="outline" onClick={() => setDeclining(true)}>
            {t('network:decline')}
          </Button>
        </div>
      )}
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      {declining && (
        <DeclineDialog
          request={request}
          onClose={() => setDeclining(false)}
          onDecline={(note) =>
            run(() => answerJoinRequest(projectId, request.id, DECLINE, note)).then(() =>
              setDeclining(false),
            )
          }
        />
      )}
    </li>
  );
}

function RequestList({ projectId, status }: { projectId: string; status: 'pending' | 'history' }) {
  const { t } = useTranslation(['projects']);
  const query = useQuery({
    queryKey: keys.projects.joinRequests(projectId, status),
    queryFn: () => listJoinRequests(projectId, status),
  });
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t(`projects:requests.${status}`)}</h2>
      <QueryBoundary query={query} skeleton={LIST}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t(
                status === 'pending' ? 'projects:requests.empty' : 'projects:requests.historyEmpty',
              )}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map((r) => (
                <RequestRow key={r.id} request={r} projectId={projectId} />
              ))}
            </ul>
          )
        }
      </QueryBoundary>
    </section>
  );
}

export function JoinRequestsPanel({ projectId }: { projectId: string }) {
  return (
    <div className="flex flex-col gap-8">
      {STATUSES.map((status) => (
        <RequestList key={status} projectId={projectId} status={status} />
      ))}
    </div>
  );
}
