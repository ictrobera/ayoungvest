import type { MyInvitationDto, OwnershipOfferDto } from '@ayoungvest/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import {
  answerInvitation,
  answerOwnershipOffer,
  myInvitations,
  myOwnershipOffers,
} from '../team/api';

import { ReauthCancelledError, useReauth } from '@/features/auth/useReauth';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';

// /invitations (PP1.7-S11, PRJ-12, D-c, A-4, A-7): invitations to join a team and ownership offers
// waiting for me. Accepting an invitation opens the project; declining tells nobody. Accepting
// ownership asks for the password again; declining tells the owner.

const LIST: SkeletonVariant = 'list';
const ACCEPT = 'accept';
const DECLINE = 'decline';

function useAnswer() {
  const { t } = useTranslation(['errors']);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { withReauth, dialog } = useReauth();
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (action: () => Promise<{ projectId: string } | undefined>, open: boolean) => {
    setProblem(null);
    try {
      const result = await action();
      await queryClient.invalidateQueries({ queryKey: keys.projects.inbox() });
      if (open && result?.projectId) await navigate(`/projects/${result.projectId}`);
    } catch (error) {
      if (error instanceof ReauthCancelledError) return;
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };
  return { run, withReauth, dialog, problem };
}

function InvitationItem({ invitation }: { invitation: MyInvitationDto }) {
  const { t } = useTranslation(['projects', 'network']);
  const { formatDate } = useFormat();
  const { run, problem } = useAnswer();
  const pending = invitation.status === 'pending';
  return (
    <li className="flex flex-col gap-2 rounded-md border p-3">
      <p>
        {t('projects:inbox.invitation', {
          project: invitation.project.title,
          permission: t(`projects:permissions.${invitation.permission}`),
        })}
      </p>
      {invitation.roleTitle && <p className="text-sm">{invitation.roleTitle}</p>}
      <p className="text-xs text-muted-foreground">
        {pending
          ? t('projects:requests.expires', { date: formatDate(new Date(invitation.expiresAt)) })
          : t(`projects:invite.status.${invitation.status}`)}
      </p>
      {pending && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void run(() => answerInvitation(invitation.id, ACCEPT), true)}>
            {t('network:accept')}
          </Button>
          <Button
            variant="outline"
            onClick={() => void run(() => answerInvitation(invitation.id, DECLINE), false)}
          >
            {t('network:decline')}
          </Button>
          <Link to={`/projects/${invitation.project.id}`} className="self-center text-sm underline">
            {t('projects:inbox.view')}
          </Link>
        </div>
      )}
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
    </li>
  );
}

function OfferItem({ offer }: { offer: OwnershipOfferDto }) {
  const { t } = useTranslation(['projects', 'network']);
  const { formatDate } = useFormat();
  const { run, withReauth, dialog, problem } = useAnswer();
  return (
    <li className="flex flex-col gap-2 rounded-md border p-3">
      <p>
        {t('projects:inbox.offer', { name: offer.from.displayName, project: offer.project.title })}
      </p>
      <p className="text-sm text-muted-foreground">
        {t('projects:inbox.offerText', { name: offer.from.displayName })}
      </p>
      <p className="text-xs text-muted-foreground">
        {t('projects:requests.expires', { date: formatDate(new Date(offer.expiresAt)) })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() =>
            void run(() => withReauth(() => answerOwnershipOffer(offer.id, ACCEPT)), true)
          }
        >
          {t('projects:inbox.acceptOwnership')}
        </Button>
        <Button
          variant="outline"
          onClick={() => void run(() => answerOwnershipOffer(offer.id, DECLINE), false)}
        >
          {t('network:decline')}
        </Button>
      </div>
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      {dialog}
    </li>
  );
}

export function InvitationsPage() {
  const { t } = useTranslation(['projects']);
  const invitations = useQuery({
    queryKey: keys.projects.inboxInvitations(),
    queryFn: myInvitations,
  });
  const offers = useQuery({ queryKey: keys.projects.inboxOffers(), queryFn: myOwnershipOffers });
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6">
      <PageMeta title={t('projects:inbox.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('projects:inbox.title')}</h1>
      {offers.data && offers.data.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t('projects:inbox.offers')}</h2>
          <ul className="flex flex-col gap-2">
            {offers.data.map((o) => (
              <OfferItem key={o.id} offer={o} />
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t('projects:inbox.invitations')}</h2>
        <QueryBoundary query={invitations} skeleton={LIST}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('projects:inbox.empty')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {rows.map((r) => (
                  <InvitationItem key={r.id} invitation={r} />
                ))}
              </ul>
            )
          }
        </QueryBoundary>
      </section>
    </section>
  );
}
