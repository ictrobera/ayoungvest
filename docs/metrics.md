# Admin metrics: definitions

ADM-02 metrics shown in the admin console (P1.13). The definitions are in
`apps/api/src/modules/admin/domain/metric-definitions.ts`. This page is their written form. Decisions:
D-559 (A-1 to A-8) and the P1.13 phase decisions of 2026-10-18.

## Common rules

- **Reporting time zone.** Every timestamp is stored in UTC. Days and weeks are counted in
  `REPORTING_TZ` (default `Africa/Addis_Ababa`, EAT, UTC+3). The page states the zone. Bucketing
  happens in application code from the UTC timestamps (A-5), so changing the zone needs no data change.
- **Weeks** start on Monday. Day granularity covers ranges of up to 120 days; longer ranges switch to
  weeks automatically (A-8).
- **Who is counted.** Members with a processing restriction (P1.12) are left out of every metric.
  Deleted members count only in the deletion metrics.
- **Aggregates only.** No metric links to named members.
- **Small numbers.** In breakdowns (sector, country, action, type), cells under 5 show as "<5".
  Totals are always true counts (A-4), so a suppressed cell can't be worked out exactly from a total.
- **Sectors of members.** A member can list several sectors; in the sign-up and activated-user
  breakdowns they count once under each (D-568), so the sector cells can add up to more than the
  total. Members without a sector count under "Not set". Projects count under their one main sector.
- **Weeks.** Most metrics add up over the week. WAU and MAU show the value on the week's last day
  (Sunday, or today for the current week), since they already count distinct members (D-570).
- **Late events.** The daily job recomputes the previous 2 reporting days. Today's values are partial
  and marked as such.

## The metrics

| Metric                    | Counts                                                                                                                                        | Placed on the day of                          | Breakdowns              | Who sees it          |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------- | -------------------- |
| Sign-ups                  | Accounts created, verified or not (A-2)                                                                                                       | `users.created_at`                            | sector, country         | Admins               |
| Verified sign-ups         | Accounts created that day that have verified their email (the gap to sign-ups shows verification drop-off)                                    | `users.created_at`                            | —                       | Admins               |
| Activated users           | Members, by sign-up day, who are verified, finished onboarding and did an activating action within `ACTIVATION_WINDOW_DAYS` (14) of sign-up | sign-up day                                   | sector, country, action | Admins               |
| Weekly active users (WAU) | Distinct members with an activity day in the 7 reporting days ending that day                                                                 | activity days                                 | —                       | Admins               |
| Monthly active users (MAU) | Distinct members with an activity day in the 30 reporting days ending that day                                                               | activity days                                 | —                       | Admins               |
| Projects published        | Projects, at their first publication                                                                                                          | `projects.published_at`                       | sector, country         | Admins               |
| Connections               | Connection requests accepted                                                                                                                  | `connections.responded_at`                    | —                       | Admins               |
| Opportunities saved       | Listings saved                                                                                                                                | `saved_opportunities.created_at`              | —                       | Admins               |
| Reports opened            | Moderation cases opened                                                                                                                       | `moderation_cases.opened_at`                  | —                       | Admins, moderators   |
| Reports closed            | Moderation cases resolved                                                                                                                     | `moderation_cases.resolved_at`                | —                       | Admins, moderators   |
| Moderation actions        | Moderator actions                                                                                                                             | `moderation_actions.created_at`               | type (action)           | Admins, moderators   |
| Account deletions         | Deletions confirmed, and accounts purged                                                                                                      | `confirmed_at` / `purged_at`                  | type (stage)            | Admins               |
| Data-subject requests     | Requests received and closed; open requests past their due date also show as a warning on the admin home                                     | `created_at` / `closed_at`                    | type (request kind)     | Admins               |

Moderators see only the moderation metrics, in their queue view.

## Moderation metrics (`GET /moderation/metrics`, S02c)

Moderators and admins (curators and members get 403). The same rules as above (Monday weeks, today
partial, "<5" in the by-type cells, up to 400 days), with these differences (D-572):

- **Only the viewer's queues.** Moderators count the cases of the moderation queue and the actions
  taken on them; admins count every queue, plus actions taken without a case, so their totals match
  the admin metrics. These series are computed live from the moderation tables, not read from
  `metrics_daily`, whose rows count every queue.
- **Median time to resolution:** the cases resolved in the range (by `resolved_at`), the median hours
  from `opened_at` to `resolved_at` (one decimal), with the number of cases. No median when none
  were resolved. Not suppressed below 5: moderators can open those cases anyway.
- **Overdue urgent cases:** open urgent cases in the viewer's queues whose review target
  (`review_due_at`) has passed, counted at the time of the request (not per day).

## Admin home warning (S02c)

`GET /admin/system/status` (admins) returns `overdueDataRequests`: data-subject requests still open or
in progress after their due date, counted at the time of the request (D-572).

## Activation

A member is **activated** when all of these hold:

1. their email is verified;
2. they finished onboarding;
3. within 14 days of sign-up (`ACTIVATION_WINDOW_DAYS`) they did at least one of: published a
   project, had a connection accepted, posted, joined a project team (an accepted join request or
   invitation), or saved an opportunity.

Follows don't count. The first time a member does each of these actions is stored with its time in
`user_activation_events`. An action after the window is still stored (it shows in the action
breakdown's data) but doesn't count towards activation, so the definition can be changed later
without losing history. A sign-up day's count is **provisional** until 14 days after that day have
passed (A-3).

## Data sources

- `user_activity_days`: one row per member per reporting day with activity, written on the first
  signed-in request of that day, with `first_seen_at` (UTC) and `reporting_tz`. Rows written before
  P1.13 used UTC days and have no `first_seen_at`. They exist in production too (live since P1.11
  and P1.12), so active-member counts for days before the P1.13 deploy are by UTC day (D-587).
- `user_activation_events`: the first time of each activating action, per member. Recorded from the
  P1.13 deploy on; nothing is backfilled, so actions before it don't count towards activation and
  "Activated members" is low for sign-ups in the 14 days before the deploy (D-587).
- `metrics_daily`: the materialized values, one row per day, metric, breakdown and breakdown value,
  with the zone they were computed in.
