# Security patches (SEC-07, D-629)

**Rule (SRS SEC-07):** dependencies are scanned weekly; a critical vulnerability is patched within
7 days. The clock starts when the alert appears (a Dependabot alert, the `security` issue from
`security.yml`, or the Monday audit by hand), not when someone reads it. "Patched" means the fix is
live in production, not only merged.

| Severity | Live in production within | Or |
|---|---|---|
| Critical | 7 days | No exception (D-154) |
| High | 30 days | An exception in `.github/audit-exceptions.json`, only if it is in dev-only dependencies with no fix yet, with a review date at most 30 days ahead (D-154) |
| Medium, low | The next monthly Dependabot run | Dismissed with a reason when the code isn't used (as D-626; the comment is at most 280 characters) |

## Who does what

- **Sabona:** reads the alerts, runs the Monday audit by hand while Actions is blocked, decides
  whether we're affected, and opens the fix PR. For a critical, the PR is open within 3 days.
  Writes down what was done in the PR, and as a D-number when an alert is dismissed or excepted.
- **Robera:** approves and merges the fix, then checks that the deploy is live (health shows the
  new commit). If Sabona is away, Robera opens a `security` issue; the 7 days still count.

## Steps

1. **Find it.** Mondays: `security.yml` runs at 06:00 UTC and opens or updates the `security`
   issue when it fails. Dependabot alerts: GitHub → Security → Dependabot. While Actions is
   blocked, run `npm audit --audit-level=high` and `npm audit --omit=dev` on `main` by hand.
2. **Decide.** Is the vulnerable code reached in production (`npm ls <package>`, the advisory's
   affected function)? If not, dismiss it with the reason, or add an exception if it's a high
   with no fix.
3. **Fix.** Prefer the Dependabot security PR; otherwise bump the parent or add an `overrides`
   entry. A version newer than 7 days is allowed only under D-177 (an official patch release that
   fixes a high or critical). Run all the checks as for any change.
4. **Ship.** Robera merges. The API deploys when GitHub's checks pass (`deploy.md` §2); while they
   can't run, Render → `ayoungvest-api` → Deploy latest commit. The web deploys from `main` on
   Cloudflare Pages (`deploy.md` §8). Check `/api/v1/health` shows the new commit.
5. **Close.** Close the alert or issue with the PR link and the date it went live.
