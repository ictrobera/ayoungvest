// Express request augmentation: request ID (PM0.2-S02) and validated input (PM0.2-S03).
declare global {
  namespace Express {
    interface Request {
      /** Request ID (PM0.2-S02). */
      id: string;
      /** Values parsed by validate() (PM0.2-S03); parts without a schema stay undefined. */
      valid: { params?: unknown; query?: unknown; body?: unknown };
    }
  }
}

export {};
