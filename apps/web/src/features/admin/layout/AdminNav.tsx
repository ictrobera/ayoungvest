import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { visibleSections } from '../sections';

import { useSession } from '@/features/auth/useSession';
import { cn } from '@/shared/lib/cn';

// Admin console navigation (PP1.2-S03, D-254): the built sections the user's roles allow, as one row
// of links that scrolls sideways when it doesn't fit. A fade on either edge shows there is more;
// keyboard focus scrolls the focused link into view; it is a labelled nav landmark with a list.

type Overflow = { left: boolean; right: boolean };
const FADE = { left: 'left-0 bg-gradient-to-r', right: 'right-0 bg-gradient-to-l' } as const;

export function AdminNav() {
  const { t } = useTranslation(['admin']);
  const { data } = useSession();
  const sections = visibleSections(data?.user?.roles ?? []);
  const listRef = useRef<HTMLUListElement>(null);
  const [overflow, setOverflow] = useState<Overflow>({ left: false, right: false });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const max = list.scrollWidth - list.clientWidth;
      setOverflow({ left: list.scrollLeft > 1, right: list.scrollLeft < max - 1 });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener('scroll', measure);
    };
  }, [sections.length]);

  if (sections.length === 0) return null;
  return (
    <nav aria-label={t('admin:nav.label')} className="relative border-b">
      <ul
        ref={listRef}
        className="flex gap-1 overflow-x-auto px-4"
        onFocus={(event) => event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })}
      >
        {sections.map((section) => (
          <li key={section.id} className="shrink-0">
            <NavLink
              to={section.path}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center border-b-2 px-3 text-sm font-medium',
                  isActive
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )
              }
            >
              {t(section.labelKey)}
            </NavLink>
          </li>
        ))}
      </ul>
      {/* Visual hints only; screen readers get the whole list. */}
      {(Object.keys(FADE) as (keyof typeof FADE)[]).map((side) => (
        <div
          key={side}
          aria-hidden
          data-testid={`admin-nav-more-${side}`}
          className={cn(
            FADE[side],
            'pointer-events-none absolute inset-y-0 w-8 from-background to-transparent transition-opacity',
            overflow[side] ? 'opacity-100' : 'opacity-0',
          )}
        />
      ))}
    </nav>
  );
}
