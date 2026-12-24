# GolfRecon release candidate · 24 December 2026

Candidate [c5020e2](https://github.com/Mikesweeney55/golfrecon/commit/c5020e2201655ce92a4072d6d231903271f77809) includes the Phase 5D baseline. [Isolated tests](https://github.com/Mikesweeney55/golfrecon/actions/runs/51624967669) run against synthetic data. The production preflight was read-only. The Phase 5D recovery project is gone.

## User-visible changes

- The personal history reader hides the known empty championship summary. The event and Cup points stay in the group. The course picker also skips standings-only events supplied through Mission history.
- The stats reader uses the golfer's own receipt links. For overlapping putting details the original receipt wins per hole. Archived rounds no longer contribute linked putting details. Unlinked receipts do not populate directional stats through a date and score guess.
- A known 12-hole course retains its assigned length on import. A partially captured 18-hole card keeps all 18 positions. Wider 12-hole features, including handicap and analytics rules, are still outside this release.
- The new cache key forces a fresh database sync. Reopen the app online on each device after release.

## Deployment sequence after approval

1. Check that main and the candidate have not diverged. Verify the newest backup, capture a private baseline and account for writes since the backup. Retain the previous frontend and both deployed function revisions. Avoid active scoring during cutover.
2. The existing main deployment trigger runs earlier migrations and deploys functions independently. Do not rely on that trigger for this release. Apply supabase/platoons-v7-sync.sql, supabase/rounds-v8.sql and supabase/rounds-v9.sql in order before switching the writers. Version 9 renames a function and must run only once. Check migration history if interrupted.
3. Verify sync_revision, archived_at, source and history tables, row security, ownership constraints and service-only access to gr_write_round_v9. Check that the old writer is inaccessible to app roles. Recompare application counts and IDs.
4. Deploy golfiq-import and platoon-import with the same _shared/round.mjs from the tested candidate. Verify both versions before publishing the matching frontend. Confirm the deployment URL and signed-in data after cache refresh on desktop and mobile.
5. Check the visible course list, gross totals, putting, Cup and War standings against the baseline. Stop on unexpected differences. If a deployment fails, hold writes, preserve data and compare against the baseline before reverting compatible builds. A Git rollback alone cannot undo database writes.

## Historical changes remain separate

No source links or archives were applied to live data. Recheck ownership, the original 18 positions, tees, alias mappings and putting values immediately before an approved historical batch. Preserve receipts, points and original scores. Keep ambiguous same-day outings separate. Log before-images and verify replay and rollback before accepting the batch.

## Verification

Both jobs passed on the candidate. The local Node run passed 60 tests. Hosted PostgreSQL passed migration, race, rollback and synthetic dump/restore checks. All six signed-in scenarios passed, including personal-first and Mission-first imports on both lengths and the two 18-hole browser control flows. At 1440 and 390 pixels, the synthetic summary was absent from the dropdown, the course average stayed 72 with 36 putts, overlapping putting details appeared once, and War ranking changes survived reload. Archiving and restoring the original round also hid and restored its secondary putting data. The runners removed their disposable containers.
