// Rate-limit policies (PM0.2-S11, plan §2.4 as amended by D-187/D-188): the single place to change
// a limit. A request is blocked when any rule of its policy trips. Domain parts (ACC-04 lockout,
// NET-03/NET-12, AI-12 quota) are enforced by services through the RateLimiter port in their phases.

export type KeyBy = 'ip' | 'user' | 'email' | 'token';
export type RateRule = { windowSec: number; max: number; keyBy: KeyBy };

const H = 3_600;

export const defaultRateLimitPolicies = {
  // Auth (D-188): per-account/token keys plus a looser per-IP rule for shared carrier/campus IPs.
  signUp: [{ windowSec: H, max: 20, keyBy: 'ip' }],
  signIn: [
    { windowSec: 900, max: 10, keyBy: 'email' }, // + ACC-04 DB lockout (P1.1)
    { windowSec: 900, max: 50, keyBy: 'ip' },
  ],
  passwordForgot: [
    { windowSec: H, max: 3, keyBy: 'email' },
    { windowSec: H, max: 20, keyBy: 'ip' },
  ],
  passwordReset: [
    { windowSec: H, max: 5, keyBy: 'token' },
    { windowSec: H, max: 30, keyBy: 'ip' },
  ],
  // Public, by email (PP1.1-S05): nobody is signed in; 20 per IP for shared IPs (D-233).
  resendVerification: [
    { windowSec: H, max: 3, keyBy: 'email' },
    { windowSec: H, max: 20, keyBy: 'ip' },
  ],
  post: [{ windowSec: H, max: 20, keyBy: 'user' }],
  comment: [{ windowSec: H, max: 60, keyBy: 'user' }],
  connectionRequest: [{ windowSec: H, max: 30, keyBy: 'user' }], // + NET-03 (P1.5)
  // Reports (PP1.11-S03a, D-470): a burst limit; the 10-a-day limit is the report rule itself.
  // The account-deletion email link (PP1.12-S03a), as the password reset link.
  deletionLink: [
    { windowSec: H, max: 5, keyBy: 'token' },
    { windowSec: H, max: 30, keyBy: 'ip' },
  ],
  // Data-subject requests (PP1.12-S05a, D-545): 5 a day per account.
  dataRequest: [{ windowSec: 24 * H, max: 5, keyBy: 'user' }],
  appeal: [{ windowSec: H, max: 10, keyBy: 'ip' }], // PP1.11-S06a: also signed out, by token
  report: [
    { windowSec: 60, max: 5, keyBy: 'user' },
    { windowSec: 60, max: 5, keyBy: 'ip' },
  ],
  // Connections, followers and mutual-connections lists (PP1.5-S04, D-286 A-6).
  connectionsList: [{ windowSec: H, max: 60, keyBy: 'user' }],
  // Who liked a post, an update or a comment (PP1.8-S08, A-5).
  likersList: [{ windowSec: H, max: 60, keyBy: 'user' }],
  // @mention suggestions while typing (PP1.8-S10).
  mentionSearch: [{ windowSec: H, max: 300, keyBy: 'user' }],
  // Search tiers (PP1.9-S02, D-e): members; accounts in their first days (SEARCH_NEW_ACCOUNT_DAYS);
  // visitors per IP. The search middleware picks one.
  searchMember: [
    { windowSec: 60, max: 60, keyBy: 'user' },
    { windowSec: H, max: 600, keyBy: 'user' },
  ],
  searchNewAccount: [
    { windowSec: 60, max: 20, keyBy: 'user' },
    { windowSec: H, max: 200, keyBy: 'user' },
  ],
  searchVisitor: [
    { windowSec: 60, max: 20, keyBy: 'ip' },
    { windowSec: H, max: 200, keyBy: 'ip' },
  ],
  // Invitations by exact email (PP1.9-S05, D-d): 20 a day per inviter.
  emailInvite: [{ windowSec: 86_400, max: 20, keyBy: 'user' }],
  // Finding someone to invite to a project (PP1.7-S05, D-321 A-10): exact email or own connections.
  message: [{ windowSec: H, max: 120, keyBy: 'user' }], // + NET-12 (P2.3)
  ai: [{ windowSec: 60, max: 20, keyBy: 'user' }], // + AI-12 daily quota (P3.10)
  upload: [{ windowSec: H, max: 60, keyBy: 'user' }],
  health: [{ windowSec: 60, max: 60, keyBy: 'ip' }], // D-187; /health/live is never limited
  // The admins' test error for error tracking (PP1.14-S00b, D-592): one a minute.
  errorTest: [{ windowSec: 60, max: 1, keyBy: 'user' }],
  // The web's CSP violation reports (PP1.14-S02, D-595 Q-4): a page with a broken policy sends many.
  cspReport: [{ windowSec: 60, max: 30, keyBy: 'ip' }],
} as const satisfies Record<string, readonly RateRule[]>;

export type PolicyName = keyof typeof defaultRateLimitPolicies;
export type RateLimitPolicies = Record<PolicyName, readonly RateRule[]>;

/** While the counter store fails these fall back to a per-instance in-memory limiter (D-187). */
export const SENSITIVE_AUTH_POLICIES: ReadonlySet<PolicyName> = new Set([
  'signIn',
  'signUp',
  'passwordForgot',
  'passwordReset',
]);

const MAX_ALLOWED = 10_000;
const KEY_BYS: ReadonlySet<string> = new Set(['ip', 'user', 'email', 'token']);

/**
 * Applies RATE_LIMIT_OVERRIDES (D-188). Returns the effective policies and, separately, any
 * problems: unknown policy, empty rule list (would remove the policy), bad rule shape, max 0 or
 * above 10,000. Problems never echo values beyond the policy name.
 */
export function resolveRateLimitPolicies(overrides: Record<string, unknown> | undefined): {
  policies: RateLimitPolicies;
  overridden: Partial<RateLimitPolicies>;
  problems: string[];
} {
  const policies: RateLimitPolicies = { ...defaultRateLimitPolicies };
  const overridden: Partial<RateLimitPolicies> = {};
  const problems: string[] = [];
  for (const [name, rules] of Object.entries(overrides ?? {})) {
    if (!(name in defaultRateLimitPolicies)) {
      problems.push(`RATE_LIMIT_OVERRIDES — invalid (unknown policy "${name}")`);
      continue;
    }
    if (!Array.isArray(rules) || rules.length === 0) {
      problems.push(`RATE_LIMIT_OVERRIDES — invalid ("${name}" needs at least one rule)`);
      continue;
    }
    const valid = rules.every(
      (rule: unknown) =>
        typeof rule === 'object' &&
        rule !== null &&
        Number.isInteger((rule as RateRule).windowSec) &&
        (rule as RateRule).windowSec >= 1 &&
        Number.isInteger((rule as RateRule).max) &&
        (rule as RateRule).max >= 1 &&
        (rule as RateRule).max <= MAX_ALLOWED &&
        KEY_BYS.has((rule as RateRule).keyBy),
    );
    if (!valid) {
      problems.push(
        `RATE_LIMIT_OVERRIDES — invalid ("${name}": each rule needs windowSec ≥ 1, max 1–${MAX_ALLOWED} and keyBy ip|user|email|token)`,
      );
      continue;
    }
    const typed = rules as RateRule[];
    policies[name as PolicyName] = typed;
    overridden[name as PolicyName] = typed;
  }
  return { policies, overridden, problems };
}
