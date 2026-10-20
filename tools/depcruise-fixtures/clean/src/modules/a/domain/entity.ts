import { randomUUID } from 'node:crypto';
import { limits } from '@ayoungvest/shared';
import { z } from 'zod';
import { base } from '../../../shared/domain/base.js';
export const entity = { id: randomUUID(), limits, schema: z.string(), base };
