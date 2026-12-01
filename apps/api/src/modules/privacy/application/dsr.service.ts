import type {
  AdminDataRequestDto,
  DataRequestCreateInput,
  DataRequestDto,
  DecideDataRequestInput,
} from '@ayoungvest/shared';

import type { TransactionRunner, Tx } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ConflictError, NotFoundError } from '../../../shared/domain/errors.js';

// Data-subject requests (PP1.12-S05a; SRS §5.3; LEG-01; D-545): a signed-in person asks to restrict,
// object, correct or something else, in writing; it is due in DSR_DUE_DAYS. Admins work through a
// queue (oldest due first, overdue flagged) and decide with a resolution the person sees in the
// email and in their list. Both sides are audited. Access and erasure are logged by S04 and S03.

export type DsrRow = {
  id: string;
  userId: string | null;
  type: DataRequestDto['type'];
  details: string;
  status: DataRequestDto['status'];
  resolution: string | null;
  dueAt: Date;
  createdAt: Date;
  closedAt: Date | null;
};

export type DsrDeps = {
  repo: {
    create(tx: Tx, row: DsrRow): Promise<void>;
    mine(userId: string): Promise<DsrRow[]>;
    find(id: string): Promise<DsrRow | null>;
    queue(input: {
      status?: DataRequestDto['status'];
      overdueAt?: Date;
      after: { dueAt: Date; id: string } | null;
      limit: number;
    }): Promise<(DsrRow & { displayName: string | null; email: string | null })[]>;
    decide(
      tx: Tx,
      id: string,
      change: {
        status: DataRequestDto['status'];
        resolution: string | null;
        handledBy: string;
        closedAt: Date | null;
      },
    ): Promise<void>;
  };
  audit: { record(tx: Tx, entry: Record<string, unknown> & { actor: Actor }): Promise<unknown> };
  sendEmail(
    template: 'received' | 'completed' | 'rejected',
    userId: string,
    vars: Record<string, string>,
    idempotencyKey: string,
  ): Promise<void>;
  tx: TransactionRunner;
  clock: Clock;
  newId: () => string;
  dueDays: number;
};

const DAY_MS = 86_400_000;
const emailDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
/** A short reference the person can quote (the end of the ID, upper case). */
const reference = (id: string) => id.replace(/-/g, '').slice(-8).toUpperCase();

const toDto = (r: DsrRow): DataRequestDto => ({
  id: r.id,
  type: r.type,
  details: r.details,
  status: r.status,
  resolution: r.resolution,
  dueAt: r.dueAt.toISOString(),
  createdAt: r.createdAt.toISOString(),
  closedAt: r.closedAt?.toISOString() ?? null,
});

export class DataRequestService {
  constructor(private readonly deps: DsrDeps) {}

  async create(actor: Actor, input: DataRequestCreateInput): Promise<DataRequestDto> {
    const now = this.deps.clock.now();
    const userId = actor.userId!;
    const row: DsrRow = {
      id: this.deps.newId(),
      userId,
      type: input.type,
      details: input.details,
      status: 'open',
      resolution: null,
      dueAt: new Date(now.getTime() + this.deps.dueDays * DAY_MS),
      createdAt: now,
      closedAt: null,
    };
    await this.deps.tx.run(async (tx) => {
      await this.deps.repo.create(tx, row);
      await this.deps.audit.record(tx, {
        actor,
        memberAction: true,
        action: 'privacy.request.create',
        targetType: 'data_request',
        targetId: row.id,
        metadata: { type: row.type },
      });
    });
    await this.deps.sendEmail(
      'received',
      userId,
      { reference: reference(row.id), dueDate: emailDate.format(row.dueAt) },
      `dsr-received-${row.id}`,
    );
    return toDto(row);
  }

  async mine(userId: string): Promise<DataRequestDto[]> {
    return (await this.deps.repo.mine(userId)).map(toDto);
  }

  /** The admin queue: oldest due first, optionally by status or only the overdue ones. */
  async queue(input: {
    status?: DataRequestDto['status'];
    overdue?: boolean;
    after: { dueAt: Date; id: string } | null;
    limit: number;
  }): Promise<{ items: AdminDataRequestDto[]; next: { dueAt: Date; id: string } | null }> {
    const now = this.deps.clock.now();
    const rows = await this.deps.repo.queue({
      ...(input.status ? { status: input.status } : {}),
      ...(input.overdue ? { overdueAt: now } : {}),
      after: input.after,
      limit: input.limit + 1,
    });
    const items = rows.slice(0, input.limit).map((r) => ({
      ...toDto(r),
      user: r.userId ? { id: r.userId, displayName: r.displayName, email: r.email } : null,
      overdue: (r.status === 'open' || r.status === 'in_progress') && r.dueAt < now,
    }));
    const last = rows.length > input.limit ? rows[input.limit - 1] : undefined;
    return { items, next: last ? { dueAt: last.dueAt, id: last.id } : null };
  }

  /** An admin moves a request on or decides it; a decision is emailed with its resolution. */
  async decide(actor: Actor, id: string, input: DecideDataRequestInput): Promise<DataRequestDto> {
    const now = this.deps.clock.now();
    const row = await this.deps.repo.find(id);
    if (!row) throw new NotFoundError('DATA_REQUEST_NOT_FOUND');
    if (row.status === 'completed' || row.status === 'rejected') {
      throw new ConflictError('DATA_REQUEST_CLOSED');
    }
    const closed = input.status !== 'in_progress';
    const change = {
      status: input.status,
      resolution: input.resolution ?? null,
      handledBy: actor.userId!,
      closedAt: closed ? now : null,
    };
    await this.deps.tx.run(async (tx) => {
      await this.deps.repo.decide(tx, id, change);
      await this.deps.audit.record(tx, {
        actor,
        action: 'privacy.request.decide',
        targetType: 'data_request',
        targetId: id,
        metadata: { status: input.status },
      });
    });
    if (closed && row.userId) {
      await this.deps.sendEmail(
        input.status === 'completed' ? 'completed' : 'rejected',
        row.userId,
        { reference: reference(id), resolution: change.resolution ?? '' },
        `dsr-decided-${id}`,
      );
    }
    return toDto({ ...row, ...change });
  }
}
