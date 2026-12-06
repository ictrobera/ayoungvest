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
// Closing returns focus to the page's Filters button by its id (R4-F3, A-3, D-611): each change
// re-renders the page under the sheet, so the button Radix remembered may be a new element.

export function FilterSheet({
  open,
  onOpenChange,
  description,
  count,
  onClear,
  returnFocusTo,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** For screen readers: what the filters are for. */
  description: string;
  count: number;
  onClear: () => void;
  /** The id of the button that opens the sheet; focus goes back to it on close. */
  returnFocusTo: string;
  /** The fields; rendered again from scratch after "Clear filters". */
  children: ReactNode;
}) {
  const { t } = useTranslation(['search', 'common']);
  const [panelKey, setPanelKey] = useState(0);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="w-full sm:max-w-md"
        onCloseAutoFocus={(event) => {
          const button = document.getElementById(returnFocusTo);
          if (!button) return;
          event.preventDefault();
          button.focus();
        }}
      >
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
