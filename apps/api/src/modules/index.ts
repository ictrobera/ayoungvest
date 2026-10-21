import type { Router } from 'express';

import type { Container } from '../container.js';

import * as health from './health/index.js';

// Every module exports `register(container, router)` from its index.ts; the router is mounted at
// /api/v1. Modules register in this order (plan M0.2 "Integration").
export type Module = { register(container: Container, router: Router): void };

export const modules: readonly Module[] = [health];
