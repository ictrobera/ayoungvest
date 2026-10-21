import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

import { ValidationError, type FieldErrors } from '../../application/errors.js';

// Server-side validation for every route (SEC-04, PM0.2-S03). Parsed values go to req.valid
// (Express 5's req.query is read-only). Body paths are bare (`email`); query/params are prefixed.
type Part = 'params' | 'query' | 'body';
type Schemas = Partial<Record<Part, ZodType>>;

export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    const fieldErrors: FieldErrors = {};
    const valid: Partial<Record<Part, unknown>> = {};
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        valid[part] = result.data;
        continue;
      }
      for (const issue of result.error.issues) {
        const path = issue.path.map(String);
        const key = (part === 'body' ? path : [part, ...path]).join('.') || part;
        (fieldErrors[key] ??= []).push(issue.message);
      }
    }
    if (Object.keys(fieldErrors).length > 0) throw new ValidationError(fieldErrors);
    req.valid = valid;
    next();
  };
}
