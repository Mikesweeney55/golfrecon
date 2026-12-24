# Phase 5B · December 22, 2026

Hold release. This branch changes both Edge functions, the shared writer, browser code, and the database contract together. No production migration, historical link, exclusion, course deletion, or deployment was made.

Past Mission imports require a choice between one round and standings only. A note marker carries that choice across sync. Known plaque identifiers, marked summaries, and explicit multi-round results formats cannot seed a course or card. Group totals without a course ID or single-round confirmation stay pending. Personal totals without hole scores require confirmation. Unmarked legacy results with a valid course and no distinguishing evidence can still look like a played round. Review them before any historical replay.

The v9 RPC checks golfer-specific source mappings, direct receipts, legacy Mission fingerprints and prior source keys under the golfer lock. Reviewed exclusions and redirects can be represented by the mapping table. No historical mappings are populated by the migration. Conflicting sources and duplicate complete cards on the same date and course require review. Putting rows now travel with the round transaction. The former RPC is retired, so deploy both writers and migration together in isolation.

Node 24 passed all 45 tests and the synthetic Phase 5 rehearsal. These use mocks and SQLite. No PostgreSQL or signed-in UI validation of this revision has run.

Next, use a new local disposable PostgreSQL cluster with an empty golfrecon_disposable database and no application roles. Run psql -X -d golfrecon_disposable -f scripts/test-phase5b.sql. That script includes the earlier v8 fixture. Separately verify the actual schema and grants in isolated staging, two-device races, fresh IDs, stale clients, secondary receipts, archived cards, putting retries, course selectors and standings. Verify provider recovery before authorizing any historical changes.
