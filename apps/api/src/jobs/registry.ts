import type { JobName, JobPayloads } from '../shared/application/ports.js';
import type { JobHandler, ScheduleSpec } from '../shared/infrastructure/queue.js';

// Job processors and repeatable schedules (PM0.2-S06). Modules register theirs in jobs/index.ts;
// the worker runtime (jobs/runner.ts) starts them.

type Processor = {
  name: JobName;
  handler: JobHandler<JobName>;
  options: { concurrency?: number };
};
type Schedule = { name: JobName; spec: ScheduleSpec; payload: JobPayloads[JobName] };

export class JobRegistry {
  private readonly byName = new Map<string, Processor>();
  private readonly scheduled: Schedule[] = [];

  process<N extends JobName>(
    name: N,
    handler: JobHandler<N>,
    options: { concurrency?: number } = {},
  ): void {
    if (this.byName.has(name)) throw new Error(`Job "${name}" already has a processor`);
    this.byName.set(name, { name, handler: handler as JobHandler<JobName>, options });
  }

  schedule<N extends JobName>(name: N, spec: ScheduleSpec, payload: JobPayloads[N]): void {
    if (!this.byName.has(name)) throw new Error(`Job "${name}" has no processor`);
    this.scheduled.push({ name, spec, payload });
  }

  processors(): readonly Processor[] {
    return [...this.byName.values()];
  }

  schedules(): readonly Schedule[] {
    return [...this.scheduled];
  }
}
