import type { Request, RequestHandler } from 'express';

import { ForbiddenError, RateLimitedError } from '../../../shared/application/errors.js';
import { markRateLimit } from '../../../shared/http/middleware/rate-limit-mark.js';
import type { PolicyName } from '../../../shared/http/rate-limit-policies.js';
import type { AbuseSubject } from '../application/search-abuse.js';

// Search limits in tiers (PP1.9-S02, D-e): visitors by IP (`searchVisitor`), accounts younger than
// SEARCH_NEW_ACCOUNT_DAYS (`searchNewAccount`) and other members (`searchMember`). A limit hit
// answers 429 SEARCH_RATE_LIMITED with the retry time ("You're searching very quickly…") and is
// added to the abuse log for the account or the hashed IP. Logging never blocks the answer. A
// blocked IP hash or a restricted account gets 403 SEARCH_RESTRICTED first (PP1.11-S05c).

export type SearchTier = Extract<PolicyName, 'searchVisitor' | 'searchNewAccount' | 'searchMember'>;

export function searchRateLimit(deps: {
  limit: (policy: SearchTier) => RequestHandler[];
  /** When the account was created; null if unknown (treated as a member). */
  accountCreatedAt: (userId: string) => Promise<Date | null>;
  newAccountDays: number;
  now: () => Date;
  hashIp: (ip: string) => string;
  recordAbuse: (subject: AbuseSubject, tier: SearchTier) => Promise<void>;
  /** An IP block or account search restriction in force (PP1.11-S05c, D-489). */
  isBlocked: (userId: string | null, ipHash: string) => Promise<boolean>;
  onLogError: (error: unknown) => void;
}): RequestHandler {
  const tierOf = async (req: Request): Promise<SearchTier> => {
    const userId = req.actor?.userId;
    if (!userId) return 'searchVisitor';
    const created = await deps.accountCreatedAt(userId);
    const young = deps.now().getTime() - deps.newAccountDays * 86_400_000;
    return created && created.getTime() > young ? 'searchNewAccount' : 'searchMember';
  };

  const handler: RequestHandler = (req, res, next) => {
    const userId = req.actor?.userId ?? null;
    void deps.isBlocked(userId, deps.hashIp(req.ip ?? '')).then(async (blocked) => {
      if (blocked) return next(new ForbiddenError('SEARCH_RESTRICTED'));
      const tier = await tierOf(req);
      const handlers = deps.limit(tier);
      let i = 0;
      const step = (error?: unknown): void => {
        if (error instanceof RateLimitedError) {
          const userId = req.actor?.userId;
          const subject: AbuseSubject = userId ? { userId } : { ipHash: deps.hashIp(req.ip ?? '') };
          deps.recordAbuse(subject, tier).catch(deps.onLogError);
          next(new RateLimitedError(error.retryAfterSec, 'SEARCH_RATE_LIMITED'));
          return;
        }
        if (error) return next(error);
        const handler = handlers[i++];
        if (!handler) return next();
        handler(req, res, step);
      };
      step();
    }, next);
  };
  // One handler that picks a tier: marked with all three (PP1.14-S01, D-594).
  return markRateLimit(handler, ['searchVisitor', 'searchNewAccount', 'searchMember']);
}
