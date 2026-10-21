// Ports implemented by infrastructure adapters (plan §1.4). Later slices add their ports here.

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
export interface TransactionRunner {
  run<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
