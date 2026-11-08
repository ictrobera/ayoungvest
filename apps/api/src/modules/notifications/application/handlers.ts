import type {
  DomainEvent,
  DomainEventType,
  EventHandler,
} from '../../../shared/application/events.js';
import type { TransactionRunner } from '../../../shared/application/ports.js';
import type { NotificationCommand } from '../domain/notification.js';

import type { NotificationService } from './notification.service.js';

// How features create notifications (PP1.4-S01, plan T3): a feature registers a small mapper from
// its domain event to notification commands; this module never imports feature modules. Each
// event's commands run in one transaction; a failure is retried by the outbox (PM0.2-S08).

export type NotificationMapper<T extends DomainEventType> = (
  event: DomainEvent<T>,
) => NotificationCommand[] | Promise<NotificationCommand[]>;

type Registration = { type: DomainEventType; map: NotificationMapper<DomainEventType> };
const registrations: Registration[] = [];

/** Called by feature modules at start-up (P1.5, P1.7, P1.8, P1.11). */
export function registerNotificationHandler<T extends DomainEventType>(
  type: T,
  map: NotificationMapper<T>,
): void {
  registrations.push({ type, map: map as unknown as NotificationMapper<DomainEventType> });
}

/** Every registered mapper as an event handler, for the outbox dispatcher (index.ts wires them). */
export function notificationEventHandlers(deps: {
  notifications: NotificationService;
  tx: TransactionRunner;
}): { type: DomainEventType; handle: EventHandler<DomainEventType> }[] {
  return registrations.map(({ type, map }) => ({
    type,
    handle: async (event) => {
      const commands = await map(event);
      if (commands.length === 0) return;
      await deps.tx.run(async (tx) => {
        for (const command of commands) await deps.notifications.run(tx, command, event.id);
      });
    },
  }));
}

/** Tests only: forget the registrations. */
export const resetNotificationHandlers = () => registrations.splice(0);
