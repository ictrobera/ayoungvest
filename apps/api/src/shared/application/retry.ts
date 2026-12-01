// Retries a task that can fail while the database is still waking up (D-566): the start-up check
// of the moderation settings once hit Prisma's P2028 ("Unable to start a transaction in the given
// time") on a cold Supabase pooler. Only errors `retryable` accepts are retried; others fail at once.

export type RetryOptions = {
  attempts: number;
  delayMs: number;
  retryable: (error: unknown) => boolean;
  onRetry?: (error: unknown, attempt: number) => void;
  sleep?: (ms: number) => Promise<void>;
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function withRetries<T>(task: () => Promise<T>, options: RetryOptions): Promise<T> {
  const sleep = options.sleep ?? wait;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= options.attempts || !options.retryable(error)) throw error;
      options.onRetry?.(error, attempt);
      await sleep(options.delayMs);
    }
  }
}

/** Prisma errors that mean "no connection in time", not a problem with the work itself. */
const CONNECTION_CODES = new Set(['P1001', 'P1002', 'P1017', 'P2024', 'P2028']);

export function isConnectionError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && CONNECTION_CODES.has(code);
}
