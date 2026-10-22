// Throttled connection-error logging (PM0.2-S07, founder decision 2026-10-22). While a backing
// service is down, its client reports an error on every reconnect attempt; this logs the first
// failure at warn (message only, no stack), then at most once a minute, and one info line when the
// connection comes back.

type MinimalLogger = {
  warn(obj: Record<string, unknown>, msg: string): void;
  info(obj: Record<string, unknown>, msg: string): void;
};

const REPEAT_MS = 60_000;

/** A short, single-line description of an error: no stack, and AggregateError parts joined. */
export function describeError(error: unknown): string {
  if (error instanceof AggregateError && error.errors.length > 0) {
    return error.errors.map(describeError).join('; ');
  }
  const message = error instanceof Error ? error.message : String(error);
  const lines = message.split('\n').filter((line) => line.trim() !== '');
  return lines.at(-1)?.trim() ?? message;
}

export function connectionLog(
  logger: MinimalLogger,
  name: 'redis' | 'postgres',
  options: { now?: () => number } = {},
) {
  const now = options.now ?? Date.now;
  let reportedAt: number | undefined;
  return {
    failed(error: unknown): void {
      const t = now();
      if (reportedAt !== undefined && t - reportedAt < REPEAT_MS) return;
      reportedAt = t;
      logger.warn({ connection: name, reason: describeError(error) }, `${name} connection error`);
    },
    /** True between a reported failure and the next recovery. */
    isDown(): boolean {
      return reportedAt !== undefined;
    },
    recovered(): void {
      if (reportedAt === undefined) return;
      reportedAt = undefined;
      logger.info({ connection: name }, `${name} reconnected`);
    },
  };
}
