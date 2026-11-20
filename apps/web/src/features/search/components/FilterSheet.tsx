import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui/sheet';

// The filter panel of a search page (PP1.9-S08, reused by the Marketplace in S10): a side sheet,
// full width on phones. Each change applies at once; "Clear filters" empties every filter, keeps
// the keyword and resets the panel's own fields (the city box keeps typed text otherwise).

export function FilterSheet({
  open,
  onOpenChange,
  description,
  count,
  onClear,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** For screen readers: what the filters are for. */
  description: string;
  count: number;
  onClear: () => void;
  /** The fields; rendered again from scratch after "Clear filters". */
  children: ReactNode;
}) {
  const { t } = useTranslation(['search', 'common']);
  const [panelKey, setPanelKey] = useState(0);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t('search:filters.title')}</SheetTitle>
          <SheetDescription className="sr-only">{description}</SheetDescription>
        </SheetHeader>
        <div key={panelKey} className="flex-1 overflow-y-auto px-4">
          {children}
        </div>
        <SheetFooter className="flex-row flex-wrap justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={count === 0}
            onClick={() => {
              onClear();
              setPanelKey((key) => key + 1);
            }}
          >
            {t('common:search.clearFilters')}
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            {t('search:filters.show')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
