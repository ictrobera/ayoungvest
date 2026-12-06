# Evidence: privacy, encryption and incidents (P1.14 R2)

Decision D-606. Requirements: PRIV-01, PRIV-03, SEC-06, LEG-01. Gate A needs every row done.

| Pass item (slice plan §5, S07) | Evidence | State (2026-12-05) |
|---|---|---|
| A purpose for every personal field; no gender or sensitive field | `docs/privacy/data-inventory.md` (generated; CI checks it) | Done (164 personal columns of 586); counsel reviews |
| Encryption doc complete | `docs/security/encryption.md` | Done; O-1 (Redis in transit) closes with H2 (Redis removed); open O-2 (Sentry at rest) |
| Breach runbook | `docs/runbooks/breach-response.md` | Done; contacts to fill (Robera) |
| Breach drill held, lessons recorded | below | **Planned** (runbook §8), with Robera |
| Privacy Notice matches behavior | `docs/privacy/notice-check.md` | Checked against the commitments; the notice v1 waits for counsel (C-1 to C-8) |

## Breach drill

Not held yet. Notes go here: date, people, the times from the runbook §8, findings, changes.
