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
