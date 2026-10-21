// Ordered shutdown hooks for the API (and the worker in PM0.2-S06).
type Hook = { name: string; fn: () => void | Promise<void> };

export type ShutdownResult = { failed: string[] };

export class Lifecycle {
  private readonly hooks: Hook[] = [];
  private running: Promise<ShutdownResult> | undefined;

  /** Registers a hook; hooks run in reverse registration order. */
  onShutdown(name: string, fn: () => void | Promise<void>): void {
    this.hooks.push({ name, fn });
  }

  /** Runs every hook once (later calls get the same promise); rejects after `timeoutMs`. */
  shutdown(timeoutMs = 10_000): Promise<ShutdownResult> {
    this.running ??= this.withTimeout(this.runHooks(), timeoutMs);
    return this.running;
  }

  private async runHooks(): Promise<ShutdownResult> {
    const failed: string[] = [];
    for (const hook of [...this.hooks].reverse()) {
      try {
        await hook.fn();
      } catch {
        failed.push(hook.name);
      }
    }
    return { failed };
  }

  private withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Shutdown timed out after ${timeoutMs} ms`)),
        timeoutMs,
      );
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
  }
}
