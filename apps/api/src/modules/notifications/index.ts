import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { noBlocks } from '../profiles/index.js';

import { notificationEventHandlers } from './application/handlers.js';
import { NotificationQueryService } from './application/notification-query.service.js';
import { NotificationService } from './application/notification.service.js';
import { noBlockList } from './application/query-ports.js';
import { notificationRoutes } from './http/notifications.routes.js';
import { PrismaActorLookup } from './infrastructure/prisma-actor.lookup.js';
import { PrismaNotificationReader } from './infrastructure/prisma-notification.reader.js';
import { PrismaNotificationRepository } from './infrastructure/prisma-notification.repository.js';

// Notifications module (PP1.4): the engine (S01) and the API (S02); the web bell follows (S03).
// Feature modules use only what is exported here.
export { registerNotificationHandler } from './application/handlers.js';
export { registerTargetResolver, type TargetResolver } from './application/target-resolvers.js';
export type { BlockList } from './application/query-ports.js';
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

export function notificationQueryService(container: Container): NotificationQueryService {
  return new NotificationQueryService({
    reader: new PrismaNotificationReader(container.prisma),
    actors: new PrismaActorLookup(container.prisma, (key) => container.storage.publicUrl(key)),
    blocks: noBlockList, // until P1.5
    cache: container.cache,
    clock: container.clock,
    newId,
    undoSeconds: container.config.NOTIFICATIONS_UNDO_SECONDS,
  });
}

export function register(container: Container, router: Router): void {
  router.use(notificationRoutes(notificationQueryService(container)));
}

/** Wires every registered notification mapper to the outbox dispatcher. */
export function registerOutboxHandlers(registry: OutboxHandlerRegistry, container: Container) {
  const handlers = notificationEventHandlers({
    notifications: notificationService(container),
    tx: container.tx,
  });
  for (const { type, handle } of handlers) registry.on(type, handle);
}
