import type {
  GrantablePermission,
  PersonResultDto,
  TeamInvitationDto,
  TeamPermission,
} from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { invite, inviteByEmail, listTeamInvitations, revokeInvitation } from './api';

import { ROUTES } from '@/app/routes';
import { searchPeople } from '@/features/search/api';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';

// The Invitations tab (PP1.7-S10, PRJ-12, D-f, D-h, D-334): owners and admins invite members found
// by name with people search (PP1.9-S09, NET-09), or by a full email address with the blind email
// invite (PP1.9-S05, D-d), which always gives the same answer; only the owner may invite as admin. "Invited people" projects show the NDA tip with the IP notice. Pending invitations can
// be revoked (admins: not the owner's admin invitations); the 90-day history follows.

const LIST: SkeletonVariant = 'list';
const STATUSES = ['pending', 'history'] as const;
const ALL: readonly GrantablePermission[] = ['admin', 'editor', 'member'];
const ADMIN_LESS: readonly GrantablePermission[] = ['editor', 'member'];
const ROLE_MAX = limits.team.roleTitleMax;
/** Enough to tell an address from a name; the API checks it properly. */
const looksLikeEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);

type Chosen =
  { kind: 'member'; id: string; displayName: string } | { kind: 'email'; email: string };
const memberChoice = (p: PersonResultDto): Chosen => ({
  kind: 'member',
  id: p.userId,
  displayName: p.displayName,
});

function InviteDialog({
  projectId,
  me,
  invitedOnly,
  onClose,
}: {
  projectId: string;
  me: TeamPermission;
  invitedOnly: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation(['projects', 'common', 'errors', 'auth']);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<PersonResultDto[] | null>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [sentByEmail, setSentByEmail] = useState(false);
  const [permission, setPermission] = useState<GrantablePermission>('member');
  const [role, setRole] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const say = (error: unknown) => {
    const { key, values } = errorMessage(error);
    setProblem(t(key, values ?? {}));
  };

  const find = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    const text = search.trim();
    if (text.includes('@')) {
      if (!looksLikeEmail(text)) return setProblem(t('auth:fieldErrors.EMAIL_INVALID'));
      return setChosen({ kind: 'email', email: text });
    }
    if (text.length < 2) return setProblem(t('projects:invite.tooShort'));
    try {
      setFound((await searchPeople({ q: text })).data);
    } catch (error) {
      say(error);
    }
  };
  const send = async () => {
    if (!chosen) return;
    setBusy(true);
    setProblem(null);
    try {
      if (chosen.kind === 'member') {
        await invite(projectId, { inviteeId: chosen.id, permission, roleTitle: role });
      } else {
        await inviteByEmail(projectId, { email: chosen.email, permission, roleTitle: role });
      }
      await queryClient.invalidateQueries({ queryKey: keys.projects.invitationsAll(projectId) });
      if (chosen.kind === 'member') onClose();
      else setSentByEmail(true);
    } catch (error) {
      say(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t('projects:invite.title')}</DialogTitle>
        </DialogHeader>
        {invitedOnly && (
          <p className="rounded-md border p-3 text-sm">
            {t('projects:invite.ndaTip')}{' '}
            <Link to={ROUTES.legalIp} className="underline">
              {t('projects:invite.ndaLink')}
            </Link>
          </p>
        )}
        {sentByEmail ? (
          <p role="status" className="text-sm">
            {t('projects:invite.emailSent')}
          </p>
        ) : !chosen ? (
          <form noValidate onSubmit={(event) => void find(event)} className="flex flex-col gap-2">
            <Label htmlFor="invite-search">{t('projects:invite.search')}</Label>
            <div className="flex gap-2">
              <Input
                id="invite-search"
                value={search}
                maxLength={254}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Button type="submit" variant="outline">
                {t('projects:invite.find')}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">{t('projects:invite.searchHint')}</p>
            {found && found.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('projects:invite.nobody')}</p>
            )}
            {found && found.length > 0 && (
              <ul className="flex flex-col gap-1">
                {found.map((p) => (
                  <li
                    key={p.userId}
                    className="flex items-center justify-between gap-2 rounded-md border p-2"
                  >
                    <span className="min-w-0 break-words">
                      <span className="font-medium">{p.displayName}</span>
                      {p.headline && (
                        <span className="block text-sm text-muted-foreground">{p.headline}</span>
                      )}
                    </span>
                    <Button variant="outline" onClick={() => setChosen(memberChoice(p))}>
                      {t('projects:invite.choose')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              {chosen.kind === 'member'
                ? t('projects:invite.chosen', { name: chosen.displayName })
                : t('projects:invite.chosenEmail', { email: chosen.email })}{' '}
              <button type="button" className="underline" onClick={() => setChosen(null)}>
                {t('projects:invite.change')}
              </button>
            </p>
            <RadioGroup
              value={permission}
              onValueChange={(v) => setPermission(v as GrantablePermission)}
              aria-label={t('projects:members.permission')}
            >
              {(me === 'owner' ? ALL : ADMIN_LESS).map((p) => (
                <div key={p} className="flex items-start gap-2">
                  <RadioGroupItem id={`invite-${p}`} value={p} className="mt-1" />
                  <Label htmlFor={`invite-${p}`} className="flex flex-col items-start gap-0.5">
                    <span>{t(`projects:permissions.${p}`)}</span>
                    <span className="text-sm font-normal text-muted-foreground">
                      {t(`projects:permissions.${p}Hint`)}
                    </span>
                  </Label>
                </div>
              ))}
            </RadioGroup>
            <Label htmlFor="invite-role">{t('projects:invite.role')}</Label>
            <Input
              id="invite-role"
              value={role}
              maxLength={ROLE_MAX}
              onChange={(event) => setRole(event.target.value)}
            />
          </div>
        )}
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t(sentByEmail ? 'common:actions.close' : 'common:actions.cancel')}
          </Button>
          {chosen && !sentByEmail && (
            <Button disabled={busy} onClick={() => void send()}>
              {t('projects:invite.send')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InvitationRow({
  projectId,
  invitation,
  me,
}: {
  projectId: string;
  invitation: TeamInvitationDto;
  me: TeamPermission;
}) {
  const { t } = useTranslation(['projects', 'errors']);
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const pending = invitation.status === 'pending';
  const mayRevoke = pending && (me === 'owner' || invitation.permission !== 'admin');
  const revoke = async () => {
    try {
      await revokeInvitation(projectId, invitation.id);
      await queryClient.invalidateQueries({ queryKey: keys.projects.invitationsAll(projectId) });
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };
  return (
    <li className="flex flex-col gap-1 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{invitation.invitee.displayName}</span>
        <Badge variant="secondary">{t(`projects:permissions.${invitation.permission}`)}</Badge>
      </div>
      {invitation.roleTitle && <p className="text-sm">{invitation.roleTitle}</p>}
      <p className="text-xs text-muted-foreground">
        {pending
          ? t('projects:requests.expires', { date: formatDate(new Date(invitation.expiresAt)) })
          : t(`projects:invite.status.${invitation.status}`)}
      </p>
      {mayRevoke && (
        <div>
          <Button variant="outline" onClick={() => void revoke()}>
            {t('projects:invite.revoke')}
          </Button>
        </div>
      )}
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
    </li>
  );
}

function InvitationList({
  projectId,
  status,
  me,
}: {
  projectId: string;
  status: (typeof STATUSES)[number];
  me: TeamPermission;
}) {
  const { t } = useTranslation(['projects']);
  const query = useQuery({
    queryKey: keys.projects.invitations(projectId, status),
    queryFn: () => listTeamInvitations(projectId, status),
  });
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t(`projects:invite.${status}`)}</h2>
      <QueryBoundary query={query} skeleton={LIST}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t(status === 'pending' ? 'projects:invite.empty' : 'projects:requests.historyEmpty')}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map((r) => (
                <InvitationRow key={r.id} projectId={projectId} invitation={r} me={me} />
              ))}
            </ul>
          )
        }
      </QueryBoundary>
    </section>
  );
}

export function InvitationsPanel({
  projectId,
  me,
  invitedOnly,
}: {
  projectId: string;
  me: TeamPermission;
  invitedOnly: boolean;
}) {
  const { t } = useTranslation(['projects']);
  const [inviting, setInviting] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button onClick={() => setInviting(true)}>{t('projects:invite.open')}</Button>
      </div>
      {STATUSES.map((status) => (
        <InvitationList key={status} projectId={projectId} status={status} me={me} />
      ))}
      {inviting && (
        <InviteDialog
          projectId={projectId}
          me={me}
          invitedOnly={invitedOnly}
          onClose={() => setInviting(false)}
        />
      )}
    </div>
  );
}
