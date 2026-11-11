import type { GrantablePermission, TeamMemberDto, TeamPermission } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { listMembers, removeMember, updateMember } from './api';
import { OfferOwnershipDialog, OwnershipBanner } from './OwnershipOffer';

import { useSession } from '@/features/auth/useSession';
import { profilePath } from '@/features/profile/resolve-param';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';

// The Members tab (PP1.7-S09, PRJ-11, PRJ-12, D-d, D-f): everyone on the team with their
// permission, role and contribution. What each person may do mirrors the server's rules (the
// server decides; this only hides, C-1): the owner manages everyone else; admins manage editors
// and members; each member writes their own role and contribution, and anyone but the owner may
// leave; an admin may step down. A teammate in a block with the viewer is "A team member".

const LIST: SkeletonVariant = 'list';
const GRANTABLE: readonly GrantablePermission[] = ['admin', 'editor', 'member'];
const STEP_DOWN: readonly GrantablePermission[] = ['editor', 'member'];
const t7 = limits.team;
const D = {
  permission: 'permission',
  remove: 'remove',
  mine: 'mine',
  leave: 'leave',
  offer: 'offer',
} as const;
type Dialogs = (typeof D)[keyof typeof D] | null;

const manages = (me: TeamPermission, target: TeamPermission) =>
  target !== 'owner' &&
  (me === 'owner' || (me === 'admin' && (target === 'editor' || target === 'member')));

function useRun(projectId: string, onDone?: () => void) {
  const { t } = useTranslation(['errors']);
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<void>) => {
    setProblem(null);
    setBusy(true);
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: keys.projects.members(projectId) });
      await queryClient.invalidateQueries({ queryKey: keys.projects.detail(projectId) });
      onDone?.();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    } finally {
      setBusy(false);
    }
  };
  return { run, problem, busy };
}

function Problem({ text }: { text: string | null }) {
  return (
    <div role="alert" className="text-sm text-destructive empty:hidden">
      {text}
    </div>
  );
}

function PermissionDialog({
  projectId,
  member,
  me,
  self,
  onClose,
}: {
  projectId: string;
  member: TeamMemberDto & { person: NonNullable<TeamMemberDto['person']> };
  me: TeamPermission;
  self: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation(['projects', 'common']);
  // Admin is the owner's to give (D-f); an admin stepping down picks editor or member.
  const options = !self && me === 'owner' ? GRANTABLE : STEP_DOWN;
  const [permission, setPermission] = useState<GrantablePermission>(
    self ? 'editor' : (member.permission as GrantablePermission),
  );
  const [role, setRole] = useState(member.roleTitle ?? '');
  const { run, problem, busy } = useRun(projectId, onClose);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>
            {self
              ? t('projects:members.stepDownTitle')
              : t('projects:members.changeTitle', { name: member.person.displayName })}
          </DialogTitle>
        </DialogHeader>
        <RadioGroup
          value={permission}
          onValueChange={(v) => setPermission(v as GrantablePermission)}
          aria-label={t('projects:members.permission')}
        >
          {options.map((p) => (
            <div key={p} className="flex items-start gap-2">
              <RadioGroupItem id={`permission-${p}`} value={p} className="mt-1" />
              <Label htmlFor={`permission-${p}`} className="flex flex-col items-start gap-0.5">
                <span>{t(`projects:permissions.${p}`)}</span>
                <span className="text-sm font-normal text-muted-foreground">
                  {t(`projects:permissions.${p}Hint`)}
                </span>
              </Label>
            </div>
          ))}
        </RadioGroup>
        {!self && (
          <>
            <Label htmlFor="member-role">{t('projects:members.roleTitle')}</Label>
            <Input
              id="member-role"
              value={role}
              maxLength={t7.roleTitleMax}
              onChange={(event) => setRole(event.target.value)}
            />
          </>
        )}
        <Problem text={problem} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              void run(() =>
                updateMember(projectId, member.person.id, {
                  ...(permission !== member.permission ? { permission } : {}),
                  ...(!self && role !== (member.roleTitle ?? '') ? { roleTitle: role } : {}),
                }),
              )
            }
          >
            {t('common:actions.saveChanges')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MineDialog({
  projectId,
  member,
  onClose,
}: {
  projectId: string;
  member: TeamMemberDto & { person: NonNullable<TeamMemberDto['person']> };
  onClose: () => void;
}) {
  const { t } = useTranslation(['projects', 'common']);
  const [role, setRole] = useState(member.roleTitle ?? '');
  const [contribution, setContribution] = useState(member.contribution ?? '');
  const { run, problem, busy } = useRun(projectId, onClose);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('projects:members.mineTitle')}</DialogTitle>
          <DialogDescription>{t('projects:members.mineText')}</DialogDescription>
        </DialogHeader>
        <Label htmlFor="mine-role">{t('projects:members.roleTitle')}</Label>
        <Input
          id="mine-role"
          value={role}
          maxLength={t7.roleTitleMax}
          onChange={(event) => setRole(event.target.value)}
        />
        <Label htmlFor="mine-contribution">{t('projects:members.contribution')}</Label>
        <Textarea
          id="mine-contribution"
          rows={3}
          value={contribution}
          maxLength={t7.contributionMax}
          onChange={(event) => setContribution(event.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          {t('projects:form.count', { used: contribution.length, max: t7.contributionMax })}
        </p>
        <Problem text={problem} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              void run(() =>
                updateMember(projectId, member.person.id, { roleTitle: role, contribution }),
              )
            }
          >
            {t('common:actions.saveChanges')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDialog({
  title,
  text,
  action,
  onConfirm,
  onClose,
  problem,
  busy,
}: {
  title: string;
  text: string;
  /** Left out: an explanation with Close only. */
  action?: string;
  onConfirm: () => void;
  onClose: () => void;
  problem: string | null;
  busy: boolean;
}) {
  const { t } = useTranslation(['common']);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <Problem text={problem} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t(action ? 'common:actions.cancel' : 'common:actions.close')}
          </Button>
          {action && (
            <Button variant="destructive" disabled={busy} onClick={onConfirm}>
              {action}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MemberRow({
  projectId,
  projectTitle,
  member,
  me,
  myId,
}: {
  projectId: string;
  projectTitle: string;
  member: TeamMemberDto;
  me: TeamPermission;
  myId: string | null;
}) {
  const { t } = useTranslation(['projects', 'errors']);
  const { formatDate } = useFormat();
  const navigate = useNavigate();
  const [open, setOpen] = useState<Dialogs>(null);
  const close = () => setOpen(null);
  const person = member.person;
  const self = !!person && person.id === myId;
  const remove = useRun(projectId, close);
  const leave = useRun(projectId, () => void navigate(`/projects/${projectId}`));
  const name = person?.displayName ?? t(`projects:members.${member.shownAs as 'a_team_member'}`);
  const canManage = !!person && !self && manages(me, member.permission);
  return (
    <li className="flex flex-col gap-2 rounded-md border p-3">
      <div className="flex items-start gap-3">
        <Avatar className="size-9">
          {person?.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" />}
          <AvatarFallback aria-hidden>{name.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            {person ? (
              <Link to={profilePath(person.id)} className="font-medium hover:underline">
                {name}
              </Link>
            ) : (
              <span className="font-medium">{name}</span>
            )}
            <Badge variant="secondary">{t(`projects:permissions.${member.permission}`)}</Badge>
            {self && (
              <span className="text-xs text-muted-foreground">{t('projects:members.you')}</span>
            )}
          </div>
          {member.roleTitle && <p className="text-sm">{member.roleTitle}</p>}
          {member.contribution && (
            <p className="text-sm break-words whitespace-pre-wrap text-muted-foreground">
              {member.contribution}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {t('projects:members.joined', { date: formatDate(new Date(member.joinedAt)) })}
          </p>
        </div>
      </div>
      {(canManage || self) && (
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <>
              <Button variant="outline" onClick={() => setOpen(D.permission)}>
                {t('projects:members.change')}
              </Button>
              <Button variant="outline" onClick={() => setOpen(D.remove)}>
                {t('projects:members.remove')}
              </Button>
              {me === 'owner' && (
                <Button variant="outline" onClick={() => setOpen(D.offer)}>
                  {t('projects:ownership.offer')}
                </Button>
              )}
            </>
          )}
          {self && (
            <>
              <Button variant="outline" onClick={() => setOpen(D.mine)}>
                {t('projects:members.editMine')}
              </Button>
              {member.permission === 'admin' && (
                <Button variant="outline" onClick={() => setOpen(D.permission)}>
                  {t('projects:members.stepDown')}
                </Button>
              )}
              <Button variant="outline" onClick={() => setOpen(D.leave)}>
                {t('projects:members.leave')}
              </Button>
            </>
          )}
        </div>
      )}
      {person && open === 'permission' && (
        <PermissionDialog
          projectId={projectId}
          member={{ ...member, person }}
          me={me}
          self={self}
          onClose={close}
        />
      )}
      {person && open === 'offer' && (
        <OfferOwnershipDialog projectId={projectId} person={person} onClose={close} />
      )}
      {person && open === 'mine' && (
        <MineDialog projectId={projectId} member={{ ...member, person }} onClose={close} />
      )}
      {person && open === 'remove' && (
        <ConfirmDialog
          title={t('projects:members.removeTitle', { name })}
          text={t('projects:members.removeText', { name })}
          action={t('projects:members.remove')}
          onConfirm={() => void remove.run(() => removeMember(projectId, person.id))}
          onClose={close}
          problem={remove.problem}
          busy={remove.busy}
        />
      )}
      {person &&
        open === 'leave' &&
        (member.permission === 'owner' ? (
          <ConfirmDialog
            title={t('projects:members.leaveTitle', { name: projectTitle })}
            text={t('errors:OWNER_MUST_TRANSFER')}
            onConfirm={close}
            onClose={close}
            problem={null}
            busy={false}
          />
        ) : (
          <ConfirmDialog
            title={t('projects:members.leaveTitle', { name: projectTitle })}
            text={t('projects:members.leaveText')}
            action={t('projects:members.leave')}
            onConfirm={() => void leave.run(() => removeMember(projectId, person.id))}
            onClose={close}
            problem={leave.problem}
            busy={leave.busy}
          />
        ))}
    </li>
  );
}

export function MembersPanel({
  projectId,
  projectTitle,
  me,
}: {
  projectId: string;
  projectTitle: string;
  me: TeamPermission;
}) {
  const myId = useSession().data?.user?.id ?? null;
  const query = useQuery({
    queryKey: keys.projects.members(projectId),
    queryFn: () => listMembers(projectId),
  });
  return (
    <QueryBoundary query={query} skeleton={LIST}>
      {(members) => (
        <div className="flex flex-col gap-4">
          {me === 'owner' && <OwnershipBanner projectId={projectId} />}
          <ul className="flex flex-col gap-2">
            {members.map((m, index) => (
              <MemberRow
                key={m.person?.id ?? `hidden-${index}`}
                projectId={projectId}
                projectTitle={projectTitle}
                member={m}
                me={me}
                myId={myId}
              />
            ))}
          </ul>
        </div>
      )}
    </QueryBoundary>
  );
}
