# MNT-01 check (W6, D-630)

**SRS MNT-01:** code is TypeScript with linting, formatting and documented components; core logic
has automated tests; every change goes through a pull request and preview deployment. Checked on
**2026-12-10** against `main`'s tree plus the open stack (#142 to #151).

**Result: met, except preview deployments:** a known gap (Sabona's call), which Robera accepts or
rejects at sign-off.

| Part | Status | Evidence |
|---|---|---|
| TypeScript | Met | All application code is TypeScript with `strict` (`apps/api/src`, `apps/web/src`, `packages/shared/src`, `functions/`); `npm run typecheck` in CI. The 41 build and ops scripts are `.mjs`: linted and covered by `test:tools`, not type-checked (D-630) |
| Linting, formatting | Met | ESLint (0 errors, 10 warnings) and Prettier in CI's checks job; depcruise for the layer rules |
| Documented components | Met | A doc comment on each of the 36 exported components and hooks in `apps/web/src/shared/**` (outside `ui/`) and `src/app/nav/**` (7 moved from `//` headers to `/** */` in this slice); the 20 generated primitives are shown in the dev gallery at `/dev/components`, which `gallery.spec.ts` checks with axe (D-209). No separate components index: the gallery is it (D-630) |
| Core logic tested | Met | Unit 121 + 586 + 651 (shared, API, web), integration 761, browser 207, run locally before each commit (D-622); every API module has integration tests |
| Every change through a PR | Met, not enforced | Every commit on `main` since 2026-10-21 is a PR merge (120 first-parent commits; the 30 before are the M0.1 and M0.2 setup). GitHub's branch protection and rulesets need a paid plan for a private repository, so this is a rule we keep, not one GitHub enforces |
| Preview deployment per change | **Not met** | Off on Render (D-421: each preview uses the free hours the live API needs) and on Cloudflare Pages (D-414: no preview may reach the live API). Stand-in: CI's browser tests run on a built app (`vite build --mode test`, `vite preview`). Comes back when the API moves to a paid plan (D-421) |

CI runs on GitHub only on merges to `main` and by hand (D-644: the free 2,000 minutes a month);
each slice runs the same steps locally before its commit and PR (D-622).
