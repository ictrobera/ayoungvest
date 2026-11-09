import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';

// "Show more" under a paged network list (PP1.5-S07/S08).

type Pager = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
};

export function ShowMore({ query }: { query: Pager }) {
  const { t } = useTranslation(['common']);
  if (!query.hasNextPage) return null;
  return (
    <Button
      variant="outline"
      className="self-start"
      disabled={query.isFetchingNextPage}
      onClick={() => void query.fetchNextPage()}
    >
      {t('common:actions.showMore')}
    </Button>
  );
}
