import type { Actor } from '../application/actor.js';

import type { UploadedFile } from './upload.js';

// Express request augmentation: request ID (PM0.2-S02), validated input (PM0.2-S03), and the
// actor and session from the session cookie (PP1.1-S03).
declare global {
  namespace Express {
    interface Request {
      /** Request ID (PM0.2-S02). */
      id: string;
      /** Values parsed by validate() (PM0.2-S03); parts without a schema stay undefined. */
      valid: { params?: unknown; query?: unknown; body?: unknown };
      /** Who is calling (PP1.1-S03): `anonymousActor` without a session. Set on /api/v1 routes. */
      actor: Actor;
      /** The current session, when signed in (PP1.1-S03). */
      session?: {
        id: string;
        userId: string;
        csrfToken: string;
        lastSeenAt: Date;
        expiresAt: Date;
        reauthAt: Date | null;
      };
      /** The uploaded file, on routes that use `upload()` (PP1.3-S06). */
      file?: UploadedFile;
    }
  }
}

export {};
