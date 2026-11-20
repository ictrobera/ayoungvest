import type { Request, RequestHandler } from 'express';

import { RateLimitedError } from '../../../shared/application/errors.js';
import type { PolicyName } from '../../../shared/http/rate-limit-policies.js';
import type { AbuseSubject } from '../application/search-abuse.js';

// Search limits in tiers (PP1.9-S02, D-e): visitors by IP (`searchVisitor`), accounts younger than
// SEARCH_NEW_ACCOUNT_DAYS (`searchNewAccount`) and other members (`searchMember`). A limit hit
// answers 429 SEARCH_RATE_LIMITED with the retry time ("You're searching very quickly…") and is
// added to the abuse log for the account or the hashed IP. Logging never blocks the answer.

export type SearchTier = Extract<PolicyName, 'searchVisitor' | 'searchNewAccount' | 'searchMember'>;

export function searchRateLimit(deps: {
  limit: (policy: SearchTier) => RequestHandler[];
  /** When the account was created; null if unknown (treated as a member). */
  accountCreatedAt: (userId: string) => Promise<Date | null>;
  newAccountDays: number;
  now: () => Date;
  hashIp: (ip: string) => string;
  recordAbuse: (subject: AbuseSubject, tier: SearchTier) => Promise<void>;
  onLogError: (error: unknown) => void;
}): RequestHandler {
  const tierOf = async (req: Request): Promise<SearchTier> => {
    const userId = req.actor?.userId;
    if (!userId) return 'searchVisitor';
    const created = await deps.accountCreatedAt(userId);
    const young = deps.now().getTime() - deps.newAccountDays * 86_400_000;
    return created && created.getTime() > young ? 'searchNewAccount' : 'searchMember';
  };

  return (req, res, next) => {
    void tierOf(req).then((tier) => {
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
}
