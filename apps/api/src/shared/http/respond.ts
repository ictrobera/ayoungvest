import type { Response } from 'express';

import { ValidationError } from '../application/errors.js';

// Success envelopes and keyset cursors (plan §2.1, PM0.2-S03).
export const ok = <T>(res: Response, data: T) => res.status(200).json({ data });
export const created = <T>(res: Response, data: T) => res.status(201).json({ data });
export const noContent = (res: Response) => res.status(204).end();
export const page = <T>(res: Response, items: T[], nextCursor: string | null) =>
  res.status(200).json({ data: items, nextCursor });

export type Cursor = { createdAt: Date; id: string };

export const encodeCursor = ({ createdAt, id }: Cursor): string =>
  Buffer.from(JSON.stringify({ c: createdAt.toISOString(), i: id })).toString('base64url');

export function decodeCursor(cursor: string): Cursor {
  const invalid = () => new ValidationError({ 'query.cursor': ['Invalid cursor'] });
  if (!/^[A-Za-z0-9_-]+$/.test(cursor)) throw invalid();
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
  const { c, i } = (parsed ?? {}) as { c?: unknown; i?: unknown };
  const createdAt = typeof c === 'string' ? new Date(c) : undefined;
  if (!createdAt || Number.isNaN(createdAt.getTime()) || typeof i !== 'string' || !i)
    throw invalid();
  return { createdAt, id: i };
}
