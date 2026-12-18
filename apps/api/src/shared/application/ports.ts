// Ports implemented by infrastructure adapters (plan §1.4). Later slices add their ports here.

import type { DomainEventType, NewDomainEvent } from './events.js';

/** Context sent with an error report: never personal data beyond the internal user id. */
export type ErrorContext = { requestId?: string; userId?: string; [key: string]: unknown };

export interface ErrorReporter {
  captureException(error: unknown, context: ErrorContext): void;
  /** Sends queued events; called on shutdown. */
  flush(timeoutMs: number): Promise<void>;
}

declare const txBrand: unique symbol;

/**
 * An open database transaction, opaque to application code (PM0.2-S05). Only infrastructure
 * repositories turn it back into a Prisma client.
 */
export type Tx = { readonly [txBrand]: true };

/**
 * Runs a unit of work in one database transaction. If `fn` throws, the transaction rolls back
 * and the error propagates unchanged. Calls don't nest (Prisma interactive transactions can't):
 * pass `tx` down instead. Prisma's default interactive-transaction timeout (5 s) applies.
 */
/** How long a transaction may wait for a connection and run (defaults: Prisma's 2 s and 5 s). */
export type TransactionOptions = { maxWaitMs?: number; timeoutMs?: number };

export interface TransactionRunner {
  run<T>(fn: (tx: Tx) => Promise<T>, options?: TransactionOptions): Promise<T>;
}

/**
 * Background job names and their payload types (PM0.2-S06). Each module declares its jobs by
 * augmenting this interface (`declare module '…/ports.js' { interface JobPayloads { … } }`).
 * Payloads are stored as JSON: they must be JSON-serializable, and a `Date` arrives as an ISO
 * string. Job processors must be idempotent (D-178); important jobs go through the outbox.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- filled by declaration merging
export interface JobPayloads {}

export type JobName = keyof JobPayloads & string;

export type JobOptions = {
  /** Milliseconds to wait before the job may run. */
  delay?: number;
  /** De-duplication key: a second enqueue with the same id is ignored. Must not contain ":". */
  jobId?: string;
  /** Total attempts including the first (default 5). */
  attempts?: number;
  /** First retry delay; doubles on each retry (default 1000 ms). */
  backoffMs?: number;
  /** Lower runs first among due jobs (default 0; emails other than account security: 1, D-663). */
  priority?: number;
  /** Delete the job as soon as it completes (default: keep it a day). */
  removeOnComplete?: boolean;
  /** Keep a failed job this long, then remove it (default: keep the last 5,000). */
  keepFailedForSeconds?: number;
};

export interface JobQueue {
  enqueue<N extends JobName>(name: N, payload: JobPayloads[N], options?: JobOptions): Promise<void>;
}

/**
 * Publishes a domain event inside the caller's transaction (PM0.2-S08): the event is stored in the
 * outbox and delivered only if the transaction commits.
 */
export interface EventPublisher {
  publish<T extends DomainEventType>(tx: Tx, event: NewDomainEvent<T>): Promise<void>;
}

/** Which bucket an object lives in (PM0.2-S09): public objects have stable URLs, private ones
 *  are only reachable through short-lived signed URLs. */
export type BucketKind = 'public' | 'private';

/** Default lifetime of a signed URL (plan §2.4). */
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 600;

/**
 * Object storage (PM0.2-S09). Keys look like `<prefix>/<name>` (plan §2.4 `<prefix>/<uuid>.<ext>`,
 * lowercase prefix, no spaces or `..`); anything else throws a RangeError before any network call.
 */
export interface Storage {
  put(input: {
    bucket: BucketKind;
    key: string;
    body: Buffer | Uint8Array;
    contentType: string;
  }): Promise<void>;
  /** Uploads a local file as a stream, never whole in memory (the data export, PP1.12-S04b). */
  putFile(input: {
    bucket: BucketKind;
    key: string;
    path: string;
    contentType: string;
  }): Promise<void>;
  /** An object's bytes as a stream; null when it doesn't exist (PP1.12-S04b). */
  getStream(input: { bucket: BucketKind; key: string }): Promise<AsyncIterable<Uint8Array> | null>;
  /** Deleting a missing key succeeds (S3 semantics). */
  delete(input: { bucket: BucketKind; key: string }): Promise<void>;
  /** Copies an object, e.g. into the moderation evidence folder (PP1.11-S03a, D-458). */
  copy(
    from: { bucket: BucketKind; key: string },
    to: { bucket: BucketKind; key: string },
  ): Promise<void>;
  /** A GET URL for a private object, valid for 1–3,600 seconds; `downloadAs` makes it a download. */
  getSignedUrl(key: string, ttlSeconds: number, options?: { downloadAs?: string }): Promise<string>;
  /** The stable URL of a public object. */
  publicUrl(key: string): string;
}

/** A file on the server's disk with the headers to serve it (PP1.14-Y1, D-646). */
export type LocalFile = {
  /** Read it to the end (or destroy it): it holds an open file. */
  stream: AsyncIterable<Uint8Array>;
  size: number;
  contentType: string;
  cacheControl: string;
};

/** What the /files routes need beyond Storage; only the disk adapter has it (PP1.14-Y1). */
export interface LocalFiles {
  /** A file's bytes and headers; null when it doesn't exist or the key is invalid. */
  open(bucket: BucketKind, key: string): Promise<LocalFile | null>;
  /** True when the link's signature matches and it hasn't expired. */
  verify(link: { key: string; exp: string; dl?: string; sig: string }): boolean;
}

/** A rendered email ready to send (PM0.2-S10). `to` is a bare address (D-185). */
export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** Lets the provider drop a duplicate of a retried send (Resend's Idempotency-Key). */
  idempotencyKey?: string;
};

export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

/** The current address of an account at send time (PM0.2-S10, D-184; implemented in P1.1). */
export type EmailRecipient = {
  email: string;
  verified: boolean;
  accountState: 'active' | 'suspended' | 'deleted';
};

export interface EmailRecipients {
  /** Null when the user doesn't exist or has no address. */
  lookup(userId: string): Promise<EmailRecipient | null>;
}

/**
 * Domain-level counters (PM0.2-S11) for limits that aren't per route, e.g. the ACC-04 lockout
 * (P1.1) or NET-03 (P1.5). Fixed window; fails open (allowed) if the store is unreachable.
 */
export interface RateLimiter {
  hit(
    key: string,
    windowSec: number,
    max: number,
  ): Promise<{ allowed: boolean; retryAfterSec: number; remaining: number }>;
}

/**
 * Current display names by user id (PP1.2-S01, D-251 A-4): looked up when shown, never stored in
 * audit entries. Users without a profile (deleted, P1.12) are missing from the result.
 */
export interface DisplayNames {
  lookup(userIds: readonly string[]): Promise<Map<string, string>>;
}

/**
 * A small key-value cache (PP1.3-S07; M0.2 D-k: added when first needed). Values are JSON. It
 * fails open: when the store is down, `get` misses and `set`/`del` do nothing (callers recompute).
 */
export interface Cache {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSec: number): Promise<void>;
  del(key: string): Promise<void>;
}
