import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  LimitExceededError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import {
  evaluateLimits,
  expiresAt,
  expiryStart,
  isCoolingDown,
  isLiveForRequester,
  isVisibleToAddressee,
  windowStart,
  type ConnectionRow,
  type ConnectionRules,
} from '../domain/connection.js';

import type { CachedBlockQuery } from './block-query.js';
import type { ConnectionRepository } from './connection-ports.js';

// Connection requests (PP1.5-S02, NET-01–03, D-282): send, accept, decline, withdraw. Blocks win;
// a decline is silent; crossing requests accept each other; limits are counted from stored rows,
// with the requester's row locked so parallel requests can't pass the limit together.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ConnectionRequested: {
      connectionId: string;
      requesterId: string;
      addresseeId: string;
      held: boolean;
    };
    ConnectionAccepted: {
      connectionId: string;
      requesterId: string;
      addresseeId: string;
      autoAccepted: boolean;
    };
    ConnectionDeclined: { connectionId: string; addresseeId: string };
    ConnectionWithdrawn: { connectionId: string; requesterId: string; addresseeId: string };
  }
}

export class ConnectionService {
  constructor(
    private readonly deps: {
      connections: ConnectionRepository;
      blocks: CachedBlockQuery;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
      rules: ConnectionRules;
    },
  ) {}

  /** Sends a request, or accepts the other person's request if they already asked (auto-accept). */
  async request(requesterId: string, addresseeId: string, note: string | null) {
    const { connections, blocks, tx } = this.deps;
    if (requesterId === addresseeId) {
      throw new ValidationError({ addresseeId: ['SELF'] }, 'CANNOT_CONNECT_SELF');
    }
    if (
      !(await connections.canBeAsked(addresseeId)) ||
      (await blocks.blockedEither(requesterId, addresseeId))
    ) {
      throw new NotFoundError('PROFILE_NOT_FOUND');
    }
    return tx.run(async (t) => {
      await connections.lockMember(t, requesterId);
      for (let attempt = 0; ; attempt++) {
        const result = await this.requestIn(t, requesterId, addresseeId, note);
        // Another request for the pair was inserted meanwhile: read it again, once.
        if (result !== 'retry' || attempt > 0) return result === 'retry' ? null : result;
      }
    });
  }

  private async requestIn(t: Tx, requesterId: string, addresseeId: string, note: string | null) {
    const { connections, clock, rules, newId } = this.deps;
    const now = clock.now();
    const row = await connections.findPair(t, requesterId, addresseeId);
    if (row?.status === 'accepted') throw new ConflictError('ALREADY_CONNECTED');
    if (
      row &&
      row.requesterId === addresseeId &&
      row.status === 'pending' &&
      now < expiresAt(row, rules)
    ) {
      // They asked first (held or not): accept, without counting toward my limits.
      await this.acceptIn(t, row, true);
      return { id: row.id, status: 'accepted' as const };
    }
    if (row && row.requesterId === requesterId && isLiveForRequester(row, now, rules)) {
      throw new ConflictError('REQUEST_PENDING'); // the same for declined: nothing is revealed
    }
    const sent = await connections.sentSince(t, requesterId, windowStart(now, rules));
    const limit = evaluateLimits(
      {
        pending: await connections.countLivePending(t, requesterId, expiryStart(now, rules)),
        sentInWindow: sent.count,
        oldestInWindow: sent.oldest,
      },
      rules,
    );
    if (!limit.ok) {
      const retryAt = limit.code === 'CONNECTION_DAILY_LIMIT' ? limit.retryAt : null;
      const seconds = retryAt ? Math.ceil((retryAt.getTime() - now.getTime()) / 1000) : 0;
      throw new LimitExceededError(
        seconds,
        limit.code,
        retryAt ? { retryAt: retryAt.toISOString() } : {},
      );
    }
    const held = !!row && isCoolingDown(row, requesterId, now, rules);
    const request = { id: row?.id ?? newId(), requesterId, addresseeId, note, held, at: now };
    if (row) await connections.reopen(t, row.id, request);
    else if (!(await connections.insert(t, request))) return 'retry' as const;
    await connections.logRequest(t, newId(), requesterId, now);
    await this.deps.events.publish(t, {
      type: 'ConnectionRequested',
      payload: { connectionId: request.id, requesterId, addresseeId, held },
    });
    return { id: request.id, status: 'pending' as const };
  }

  async accept(userId: string, id: string): Promise<void> {
    await this.deps.tx.run(async (t) => {
      const row = await this.incoming(t, userId, id);
      await this.acceptIn(t, row, false);
    });
  }

  /** Silent: nothing tells the requester (your decision). */
  async decline(userId: string, id: string): Promise<void> {
    const { connections, clock, events, tx } = this.deps;
    await tx.run(async (t) => {
      const row = await this.incoming(t, userId, id);
      const now = clock.now();
      await connections.setStatus(t, row.id, 'declined', now, { declinedAt: now });
      await events.publish(t, {
        type: 'ConnectionDeclined',
        payload: { connectionId: row.id, addresseeId: userId },
      });
    });
  }

  /** The request still counts toward the daily limit (your decision). */
  async withdraw(userId: string, id: string): Promise<void> {
    const { connections, clock, events, tx, rules } = this.deps;
    await tx.run(async (t) => {
      const row = await connections.findById(t, id);
      if (!row || row.requesterId !== userId || !isLiveForRequester(row, clock.now(), rules)) {
        throw new NotFoundError('CONNECTION_REQUEST_NOT_FOUND');
      }
      await connections.setStatus(t, row.id, 'withdrawn', clock.now());
      await events.publish(t, {
        type: 'ConnectionWithdrawn',
        payload: { connectionId: row.id, requesterId: userId, addresseeId: row.addresseeId },
      });
    });
  }

  /**
   * Removes a connection silently (PP1.5-S03, your decision): connection-created follows go,
   * follows people added themselves stay; either may send a new request under the normal rules.
   */
  async remove(userId: string, otherId: string): Promise<void> {
    const { connections, clock, tx } = this.deps;
    await tx.run(async (t) => {
      const row = await connections.findPair(t, userId, otherId);
      if (row?.status !== 'accepted') throw new NotFoundError('NOT_CONNECTED');
      await connections.setStatus(t, row.id, 'removed', clock.now());
      await connections.deleteConnectionFollows(t, userId, otherId);
    });
  }

  /** A request this member may answer; anyone else's, held or expired, is "not found". */
  private async incoming(t: Tx, userId: string, id: string): Promise<ConnectionRow> {
    const row = await this.deps.connections.findById(t, id);
    if (
      !row ||
      row.addresseeId !== userId ||
      !isVisibleToAddressee(row, this.deps.clock.now(), this.deps.rules)
    ) {
      throw new NotFoundError('CONNECTION_REQUEST_NOT_FOUND');
    }
    return row;
  }

  /** Connected, and both follow each other unless they opted out (your decision). */
  private async acceptIn(t: Tx, row: ConnectionRow, autoAccepted: boolean) {
    const { connections, clock, events } = this.deps;
    const now = clock.now();
    await connections.setStatus(t, row.id, 'accepted', now);
    const follows = [
      ...(row.requesterFollowOptOut
        ? []
        : [{ followerId: row.requesterId, targetId: row.addresseeId }]),
      ...(row.addresseeFollowOptOut
        ? []
        : [{ followerId: row.addresseeId, targetId: row.requesterId }]),
    ];
    await connections.followEachOther(t, follows, now);
    await events.publish(t, {
      type: 'ConnectionAccepted',
      payload: {
        connectionId: row.id,
        requesterId: row.requesterId,
        addresseeId: row.addresseeId,
        autoAccepted,
      },
    });
  }
}
