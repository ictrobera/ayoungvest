import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { showToast } from '@/shared/ui/toast';

// One section of the edit page (PP1.3-S13): a heading and its own save.

export function EditSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t pt-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Confirms a save with a toast. */
export function useSaved(key = 'profile:edit.saved') {
  const { t } = useTranslation(['profile']);
  return () => showToast((toast) => toast.success(t(key)));
}
