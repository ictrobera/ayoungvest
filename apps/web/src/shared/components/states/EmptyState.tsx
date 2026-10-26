import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

// Nothing to show yet (PM0.3-S08, UI-03). Text comes already translated from the feature.

export type EmptyStateProps = {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** A button or link, e.g. "Post a project". */
  action?: ReactNode;
};

/** An icon, title, optional description and action for a list or page with nothing to show (UI-03). */
export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-2 px-4 py-12 text-center">
      {Icon && <Icon className="mb-2 size-10 text-muted-foreground" />}
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
