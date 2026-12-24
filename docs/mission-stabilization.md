# Mission stabilization log

## Review 1 · baseline 1ec0e83a2a3ffa7fdaf8f5c2a8c466c70c9dcde7

**Hold release.** This branch contains offline-tested changes only. The baseline commit is a source recovery point. No database snapshot, migration, historical cleanup, production validation or deployment was performed. No live credentials or player records are needed for these checks.

### How the data moves

1. past-mission-import.js resolves players and builds or updates a completed Mission. platoon-mission-core.js prepares official results, scores the Cup and derives member scorecard seeds. A War groups child Missions through GR_WAR in notes. Its standings use completed children.
2. index.html writes local state, queues a delayed save and can separately claim the signed-in player's round via golfiq-import. platoons-v15-real.js serializes the full group and combines returned data with local fields.
3. platoon-import saveState writes group metadata, members, Missions keyed by client_key and participants, then attempts personal rounds for every linked member. This is a sequence of independent writes. A group save can succeed with personal errors.
4. The two paths to personal rounds have different matching rules. The browser also collapses local rounds by date, course and gross. A pass at one layer does not establish that a reload on a second device will agree.

### Evidence and decisions

Seven of the initial eight probes failed at baseline. The control was an edit retaining the original ID. In an offline replay a new ID with one changed gross doubled 16 points to 32. A different course with the same results collapsed two outings into one. A simulated stale snapshot issued a delete for an omitted Mission. Sparse hole 10 also filled hole 1. Failed updates counted as saved. A same-score prior round could be reassigned across courses.

- A normal save may no longer delete missing Missions. Use explicit deletion. Historical duplicate reconciliation needs a reviewed list of obsolete IDs.
- New completed imports receive a durable v2 key from the Mission ID. On a day with completed Missions the import asks for the record to update or 0 for a distinct round. Cancel leaves the choice unresolved. Legacy records retain their old keys. Grouping adds course, tee time and War context for legacy keys. No bulk rekeying.
- Server personal writes map numbered holes by number, preserve filled scores, check write responses, and avoid taking another Mission's source key. Conflicting course matches can now require review. The browser still needs to display these errors.

### Reproduce offline

Run in the repository root with Node 24. The new suite uses isolated JavaScript modules, selected TypeScript functions and a simulated database. It does not exercise the browser dialog, real database constraints, authentication, network timing or deployment.

~~~sh
node scripts/test-platoon-scripts.mjs
node scripts/test-mission-phases.mjs
node scripts/test-mission-personal-holes.mjs
node scripts/test-mission-integrity.mjs
~~~

Observed 6 scripts parsed and 90 + 9 + 12 checks passed. Some older checks only inspect source strings. Repeat on every change.

### Release gates in order

1. **Server acknowledgement and concurrency.** In index.html savePlatoonLocal returns before pushPlatoonServer finishes. past-mission-import.js awaits that immediate return. Surface pending, partial and failed saves, including personalRounds.errors. Serialize client saves, refuse stale revisions on the server, and prevent older responses from overwriting edits. Test two devices saving out of order, deletion followed by stale replay, network failure and retry. Omission protection alone cannot prevent stale edits or resurrection.
2. **One personal link per member and outing.** Align findPersonalRoundForMissionSeed, collapseDuplicateMissionPersonalRounds, golfiq-import and platoon-import. Prefer persisted links, scope by group and member, and avoid score-only merges. Reconcile edits to totals without overwriting manual hole detail. Check same-course replay, course aliases, guest claims, totals-only corrections, partial cards, 9/12/18-hole lengths and concurrent imports. The current Mission path assumes 18. Verify active schema and uniqueness constraints in an isolated database first.
3. **Legacy history.** Obtain a verified backup and test restore before any approved data changes. Build a read-only report grouping suspect Missions, participants, personal round links, orphans, Cup totals and War children. Compare before and after by ID. Resolve ambiguous records individually. Do not run automated cleanup on production.
4. **Staging.** Test the actual import dialog, cancellation, refresh, separate devices, photo retention, two equal scores, changed results and partial failure. Test Home, Calendar, Locker and standings after reload. Require an isolated backend. Preview guards may suppress writes.
5. **Release review.** Refresh script cache versions in index.html. Review deploy-platoon-import.yml, which targets main, uses a trigger file and runs migration and deploy independently. Pin the reviewed revision, verify migrations before rollout, and test rollback with both legacy and new keys. Require explicit production authorization. Reverting source alone cannot undo data writes.

## Review 2 · isolated branch

Code recovery references are backup/main-20261220-1ec0e83 and backup/stabilization-20261220-df997f4. These cover Git history only.

- Retired the competing mobile save override. The queue serializes group snapshots, checks server acknowledgement, prevents delayed refreshes from replacing pending edits and surfaces partial personal writes.
- The proposed sync_revision column rejects stale writers. A failed request can leave partial group changes. A terminated worker can strand a busy token. Inspect before recovery. This is not a transaction across the entire group.
- The shared Round writer and proposed gr_write_round function keep an existing UUID, use optimistic updates, record versions and support archive and restore. Separate putting details are still written after the Round transaction. Check retries. Automatic replay and same-score deletion on bootstrap were removed.
- The new personal import offers same-day selection. Mission matching still uses a legacy single-candidate heuristic. Explicit links and verified hole counts remain release prerequisites. See golfrecon-model.md.
- Run all scripts/test-*.mjs with Node 24. Run scripts/test-browser-offline.py with Playwright and a Chromium executable. The Node tests use synthetic stores. Neither migration has been executed, and browser behavior remains unverified.

**Hold production.** Obtain a provider-managed backup and verify a restore. Test both SQL drafts in a disposable staging project with representative schema constraints, then deploy both functions alongside the matching browser bundle there. Check role grants, concurrent submissions, interrupted saves, archive and restore, cross-device conflicts, exact personal ID retention, and 9/12/18-hole cards. The current deployment workflow does not apply these drafts. No production rollout or historical repair is authorized by this log.

## Review 3 · Phase 3 checkpoint · December 20, 2026 ET

Branch under test at d2cd349. The temporary Supabase preview used PostgreSQL 17 with the application schema and no copied data. Initial user, Platoon, Round and import counts were zero. Both draft migrations applied. The preview was deleted after testing and the branch list was checked.

- The database writer accepted synthetic 12-hole and 18-hole records. Retrying a creation preserved identity. Enrichment, archive and restore kept both the Round ID and import ID. Stale changes were rejected.
- Two concurrent requests using the same version yielded one accepted edit and one rejected stale edit.
- The database rejected an implicit duplicate and accepted an explicitly separate same-day Round with the same score. A failed course reference rolled back without leaving an extra import.
- Synthetic data round-tripped through JSON into temporary tables. All 19 rows across five tables matched, including three import links and ten change-history links. This did not test a provider snapshot restore.
- The scheduled backup screen showed two available restore points. Storage objects are excluded. No production changes were made.

### Next priority · Phase 4

Test signed-in personal and Mission entry in both orders through the actual UI and Edge Functions with an isolated backend. Verify 12-hole Missions specifically because the Mission importer assumes 18. Test conflicting scores, cross-device edits and archive recovery. Browser checks and a full backup restore remain unverified. The temporary preview no longer exists. Keep production on hold.

### Backlog · Phase 5

Investigate historical War results treated as a course and personal Round. Reconcile source links and totals before correcting records. Keep Campaign feature ideas separate until stabilization is validated. Use docs/golfrecon-model.md for the agreed vocabulary.

## Review 4 · Scope decision · December 20, 2026 ET

Owner approved deferring 12-hole Mission support while continuing Phase 4 with 18-hole workflows. Keep the five previously reported 12-hole failures recorded as known failures (prior conversational report: 30/30 regression and 6/6 18-hole checks passed; 0/5 12-hole checks passed; not independently rerun in this review). Do not count deferred failures as passes or claim 12-hole support. Preserve existing 12-hole data; do not truncate or fabricate holes.

### Deferred TODO
- Remove hardcoded 18-hole assumptions in Mission entry/import and personal Round linking.
- Verify 12-hole scoring, handicap handling, partial scorecards, persistence, and War leaderboards using Calusa Green in isolated staging.
- Rerun the five known failing cases and full regression suite before declaring 12-hole support.

### Continue Phase 4
- [ ] Verify signed-in personal-first and Mission-first entry, duplicate prevention, edits and partial cards for 18-hole rounds.
- [ ] Verify cross-device conflicts, failed saves/retries, archive/restore, and standings after reload.
- [ ] Verify standalone Wars/Missions and existing historical data without production writes.
- [ ] Verify isolated backend and browser workflows; obtain verified backup/restore before release.

Documentation-only checkpoint. No tests rerun, migrations executed, or production changes authorized. Hold production. Campaign implementation remains separate.

## Review 5 · Phase 4 automated checks · December 21, 2026

[Run 50956678893](https://github.com/Mikesweeney55/golfrecon/actions/runs/50956678893) tested 0158a47 on GitHub-hosted runners. The signed-in job used disposable local Supabase, both Edge Functions and synthetic accounts. Cleanup succeeded. Only test and documentation files changed.

| Check | Result |
| --- | --- |
| Synthetic migrations and dump/restore | Passed. Four tables compared in a second database. Provider recovery and storage remain unverified. |
| Offline regression and navigation | Passed, including 90 Mission phase checks and mobile and desktop navigation. |
| Blue 18-hole import contracts | 6 of 6 passed, including partial scorecard positions. |
| Signed-in 18-hole entry | Both orders passed. Retry from a second browser retained Round and import IDs. Duplicate, stale snapshot and conflicting hole changes were rejected. Archive, restore, putting details and reload passed at 390 and 1440 pixels. |
| War standings | After mobile reload the points leader changed when 4 points became 1 against 2. Gross and net totals stayed intact. The unrelated Mission was excluded and the single personal Round retained its ID. |
| Green 12-hole cases | Deferred. Five offline failures plus two signed-in failures keep the workflow red. Personal-first linking was refused and Mission-first produced an 18-hole course and count. |

### Remaining verification

The browser drives login and reload, then uses application request functions and the standings calculator. Still exercise the actual score entry, file upload, cancel, retry and leaderboard controls on both layouts. Check historical links against an authorized isolated dataset and verify full backup recovery before release. Production stays on hold.

## Review 6 · December 21, 2026 · Browser controls and historical scoring

[Before the fixes](https://github.com/Mikesweeney55/golfrecon/actions/runs/50963050007) the second Save Round button remained disabled at both viewport widths. [After the fixes](https://github.com/Mikesweeney55/golfrecon/actions/runs/50963423743) commit 320e44e passed the following checks.

- Signed-in Chromium at 390 and 1440 pixels exercised screenshot selection, review, back, cancel, simulated 503 and retry, a second import, same-day prompt cancellation, confirmed merge and net score editing with reload. Both IDs survived the merge. The fixture supplied parser responses. Image recognition accuracy and physical iOS devices remain unverified.
- The visible War table ranked the expected leader before and after a points correction. The test used application requests to set up the Mission and change points, then opened Platoons through the UI.
- All 12 local Node regression suites passed. A synthetic regression reproduced a personal write from an old 2026 Masters plaque payload before the fix. Browser hydration now removes derived scorecard seeds for that aggregate and the server skips it. The plaque, Cup points and a legitimate net-only round are preserved.
- Five offline and two signed-in 12-hole failures remain deferred. Both CI jobs still report failure.

No production deployment or historical cleanup. Review existing course and Round references in an isolated copy before proposing repairs. Verify provider backup recovery before release. The new guards prevent future writes through the tested paths once deployed. They leave earlier records in place.

## Review 7 · Phase 5 read-only reconciliation · December 21, 2026 ET

The [candidate report](phase5-read-only.sql) targets the production schema before archive support. Run privately and retain result IDs outside source control. This review used SELECT queries only. No player records were modified.

- **Aggregate plaque.** A championship summary produced an empty individual scorecard. Verify the historic seed, source, import and absence of hole data together. Preserve the Mission, plaque, Cup points and source history. Rehearse excluding the false personal record and its unused course listing after verifying the prevention fix.
- **Repeated dates.** Two likely duplicate pairs have equal totals and only one detailed card each. Resolve course aliases and tee conflicts individually. A third date contains distinct courses and one empty card. Do not combine those outings. Confirm the empty card's event scope separately.
- **Additional sources.** Six unlinked receipts each matched an already linked Mission Round on golfer, date, gross, net and all 18 hole scores. Preserve both receipts and their putting details. Rehearse a secondary association without replacing the existing import ID or creating another Round.
- **Integrity.** No dangling Round import or course references, repeated per-user source keys, invalid participant references or broken tagged War parents were found. Legacy Mission source keys remain important because the dedicated Round link table was empty.

Before any repair, verify backup restoration in isolation, compare IDs and counts before and after, retain ambiguous cases, check personal statistics and unchanged standings, and replay imports to test idempotence. A production change still needs separate authorization.
