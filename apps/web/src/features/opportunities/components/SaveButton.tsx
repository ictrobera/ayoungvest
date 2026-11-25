import type { SavedOpportunityDto } from '@ayoungvest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookmarkCheckIcon, BookmarkIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import { getSavedOpportunities, saveOpportunity, unsaveOpportunity } from '../api';

import { signInPath } from '@/features/auth/next-path';
import { useSession } from '@/features/auth/useSession';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Button, buttonVariants } from '@/shared/ui/button';
import { showToast } from '@/shared/ui/toast';

// Save / Saved (PP1.10-S07a; OPP-06; A-5; approved labels): a private bookmark, for signed-in
// members (no verified email needed). It changes at once and rolls back if the server says no.
// Visitors get "Save" as a link to sign in, coming back here afterwards.

export function SaveButton({ id }: { id: string }) {
  const { t } = useTranslation(['opportunities', 'errors']);
  const signedIn = !!useSession().data?.user;
  const location = useLocation();
  const queryClient = useQueryClient();
  const saved = useQuery({
    queryKey: keys.opportunities.saved(),
    queryFn: getSavedOpportunities,
    enabled: signedIn,
  });
  const isSaved = saved.data?.some((row) => row.id === id) ?? false;
  const toggle = useMutation({
    mutationFn: (next: boolean) => (next ? saveOpportunity(id) : unsaveOpportunity(id)),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: keys.opportunities.saved() });
      const before = queryClient.getQueryData<SavedOpportunityDto[]>(keys.opportunities.saved());
      queryClient.setQueryData<SavedOpportunityDto[]>(keys.opportunities.saved(), (rows = []) =>
        next
          ? [{ id, available: false, savedAt: new Date().toISOString() }, ...rows]
          : rows.filter((row) => row.id !== id),
      );
      return { before };
    },
    onError: (error, _next, context) => {
      queryClient.setQueryData(keys.opportunities.saved(), context?.before);
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.opportunities.saved() }),
  });

  if (!signedIn) {
    return (
      <Link
        to={signInPath(`${location.pathname}${location.search}`)}
        className={buttonVariants({ variant: 'outline' })}
      >
        <BookmarkIcon aria-hidden />
        {t('opportunities:save')}
      </Link>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={isSaved}
      aria-label={isSaved ? t('opportunities:unsave') : undefined}
      disabled={saved.isPending}
      onClick={() => toggle.mutate(!isSaved)}
    >
      {isSaved ? <BookmarkCheckIcon aria-hidden /> : <BookmarkIcon aria-hidden />}
      {isSaved ? t('opportunities:saved') : t('opportunities:save')}
    </Button>
  );
}
