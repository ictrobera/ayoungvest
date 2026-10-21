// Time comes through a port so tests can control it (plan §1.5, PM0.2-S05).
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
