import { z } from 'zod';

import { limits } from '../constants/limits.js';

// Response envelopes and cursor pagination (plan §2.1), shared by the API and the web app.
export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.record(z.string(), z.unknown()).optional(),
    requestId: z.string().min(1),
  }),
});
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

export const dataEnvelope = <T extends z.ZodType>(data: T) => z.object({ data });

export const listEnvelope = <T extends z.ZodType>(item: T) =>
  z.object({ data: z.array(item), nextCursor: z.string().nullable() });

export const cursorQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(limits.pagination.maxLimit)
    .default(limits.pagination.defaultLimit),
});
export type CursorQuery = z.infer<typeof cursorQuerySchema>;
