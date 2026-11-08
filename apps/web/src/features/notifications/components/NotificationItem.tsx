import type { NotificationActor, NotificationItem as Item } from '@ayoungvest/shared';
import { ShieldAlertIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useMarkRead } from '../hooks';

import { cn } from '@/shared/lib/cn';
import { useFormat } from '@/shared/lib/useFormat';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';

// One notification (PP1.4-S03, NOT-01, TRS-05, D-b, A-3): its text comes from
// `notifications:types.<type>`; grouped likes name up to two people plus a count; a removed account
// is "Someone"; removed content can't be opened. Opening an item marks it read.

const initial = (actor: NotificationActor | null) =>
  actor?.displayName.trim().charAt(0).toUpperCase() ?? '?';

function useActorText(item: Item) {
  const { t } = useTranslation(['notifications']);
  const names = item.actors.map((a) => a?.displayName ?? t('notifications:someone'));
  const [first = t('notifications:someone'), second] = names;
  if (item.actorCount <= 1 || !second) return first;
  if (item.actorCount === 2) return t('notifications:names.two', { first, second });
  return t('notifications:names.more', { first, second, count: item.actorCount - 2 });
}

export function NotificationItem({ item }: { item: Item }) {
  const { t } = useTranslation(['notifications']);
  const { formatRelative } = useFormat();
  const read = useMarkRead();
  const actor = useActorText(item);
  const text = t(`notifications:types.${item.type}`, {
    actor,
    target: item.target?.label ?? t('notifications:thisItem'),
  });
  const unread = !item.readAt;
  const open = () => {
    if (unread) read.mutate(item.id);
  };
  const body = (
    <>
      <Avatar className="size-10 shrink-0">
        {item.actors[0]?.avatarUrl && <AvatarImage src={item.actors[0].avatarUrl} alt="" />}
        <AvatarFallback aria-hidden>
          {item.urgent ? <ShieldAlertIcon className="size-5" /> : initial(item.actors[0] ?? null)}
        </AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {item.urgent && (
          <span className="text-xs font-semibold text-destructive">
            {t('notifications:important')}
          </span>
        )}
        <span className={cn('break-words', unread && 'font-semibold')}>{text}</span>
        {item.targetRemoved && (
          <span className="text-sm text-muted-foreground">{t('notifications:unavailable')}</span>
        )}
        <span className="text-xs text-muted-foreground">
          {formatRelative(new Date(item.lastActivityAt))}
        </span>
      </span>
      {unread && (
        <span className="mt-2 size-2.5 shrink-0 rounded-full bg-primary">
          <span className="sr-only">{t('notifications:unread')}</span>
        </span>
      )}
    </>
  );
  const rowClass = cn(
    'flex w-full items-start gap-3 rounded-md p-3 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
    unread && 'bg-primary/5',
  );
  return item.target ? (
    <Link to={item.target.href} onClick={open} className={rowClass}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={open} className={rowClass}>
      {body}
    </button>
  );
}
