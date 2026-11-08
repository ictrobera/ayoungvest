import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { noBlocks } from '../profiles/index.js';

import { notificationEventHandlers } from './application/handlers.js';
import { NotificationService } from './application/notification.service.js';
import { PrismaNotificationRepository } from './infrastructure/prisma-notification.repository.js';

// Notifications module (PP1.4): the engine (S01); the API (S02) and the web bell (S03) follow.
// Feature modules use only what is exported here.
export { registerNotificationHandler } from './application/handlers.js';
export type { NotificationMapper } from './application/handlers.js';
export type { NotificationRepository } from './application/ports.js';
export { unreadCountCacheKey } from './application/notification.service.js';
export type { NotificationCommand, NotificationTarget } from './domain/notification.js';
export { NOTIFICATION_RULES, typesInRetention } from './domain/notification-types.js';

export function notificationRepository(container: Container) {
  return new PrismaNotificationRepository(container.prisma);
}

export function notificationService(container: Container): NotificationService {
  return new NotificationService({
    notifications: notificationRepository(container),
    blocks: noBlocks, // until P1.5
    cache: container.cache,
    clock: container.clock,
    newId,
  });
}

/** No routes yet (S02). */
export function register(): void {}

/** Wires every registered notification mapper to the outbox dispatcher. */
export function registerOutboxHandlers(registry: OutboxHandlerRegistry, container: Container) {
  const handlers = notificationEventHandlers({
    notifications: notificationService(container),
    tx: container.tx,
  });
  for (const { type, handle } of handlers) registry.on(type, handle);
}
