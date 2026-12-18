## Slice / summary

- **Slice ID:** <!-- e.g. PM0.1-S07 (branch slice/<slice-id>, D-152) -->
- **Requirement IDs:** <!-- SRS IDs, e.g. MNT-01, SEC-02 -->
- **What changed:**

## Test evidence

<!-- Commands run and results (lint, typecheck, test, test:tools, depcruise, build), manual checks, screenshots for UI changes. -->

## New dependencies

<!-- List every new dependency and why: name@exact-version, runtime or dev, publish date (> 7 days old), one-line justification (plan §1.2 rule). Include notable packages that tools add indirectly (e.g. a CLI's own dependencies) and any package removed. Write "none" if none. -->

## Database / migrations

<!-- Migration notes and rollback, or "none". -->

## Checklist

- [ ] The CI steps pass locally (GitHub runs CI only after the merge to `main`, D-644).
- [ ] List every new dependency and why (see "New dependencies" above).
- [ ] Decisions recorded in the slice notes / decision log (§13.4).
- [ ] No secrets, real user data or `.env` files committed; `VITE_*` variables hold no secrets.
- [ ] Adds an Ethiopia-specific assumption? If yes, the Ethiopia assumptions list is updated.
- [ ] Founder approval before merge (D-152).
