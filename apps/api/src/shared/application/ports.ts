// Ports implemented by infrastructure adapters (plan §1.4). Later slices add their ports here.

/** Context sent with an error report: never personal data beyond the internal user id. */
export type ErrorContext = { requestId?: string; userId?: string; [key: string]: unknown };

export interface ErrorReporter {
  captureException(error: unknown, context: ErrorContext): void;
  /** Sends queued events; called on shutdown. */
  flush(timeoutMs: number): Promise<void>;
}
