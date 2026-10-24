// Domain events (PM0.2-S08, plan §1.5). Each module declares its events by augmenting this map:
// `declare module '…/events.js' { interface DomainEventMap { UserSignedUp: { userId: string } } }`.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- filled by declaration merging
export interface DomainEventMap {}

export type DomainEventType = keyof DomainEventMap & string;

/** What a use case publishes; `occurredAt` is set from the clock when it is stored. */
export type NewDomainEvent<T extends DomainEventType = DomainEventType> = {
  [K in T]: { type: K; payload: DomainEventMap[K] };
}[T];

/** What a handler receives. */
export type DomainEvent<T extends DomainEventType = DomainEventType> = {
  [K in T]: { id: string; type: K; payload: DomainEventMap[K]; occurredAt: string };
}[T];

/**
 * Handles one event type. Delivery is at least once (a crash or a failing sibling handler means
 * it runs again) and order is best effort, so handlers must be idempotent and must not assume
 * order. Work that takes longer than a few seconds belongs in a BullMQ job (enqueue it here).
 */
export type EventHandler<T extends DomainEventType> = (event: DomainEvent<T>) => Promise<void>;
