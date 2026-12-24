# Phase 5C · December 23, 2026 ET

[GitHub Actions run 51483413188](https://github.com/Mikesweeney55/golfrecon/actions/runs/51483413188) tested a8c2a36 on disposable runners. All 18-hole cases passed. Both jobs report failure because the deferred 12-hole cases remain in the suite. No release or historical changes.

- PostgreSQL 17 passed v8 and v9 migrations, duplicate rejection, alias replay, exclusions, cross-owner link rejection and rollback after a forced putting failure. Two concurrent identical requests returned the same ID with one Round, one receipt and one putting row.
- Synthetic dump and restore matched across six tables including source links and putting details. Provider backup recovery and storage objects remain unverified.
- Six 18-hole contract checks passed, including sparse scores. All four signed-in 18-hole paths passed with both Edge Functions running locally. Desktop and mobile covered retry, same-day merge and correction. Cross-device retry retained IDs. Archive, restore and War standings survived reload.
- Five 12-hole contract checks and both signed-in 12-hole cases failed. Personal-first linking rejects the course mismatch. Mission-first creates an 18-hole Green course. Keep 12-hole imports out of release scope and address this before using Green.
- Cleanup succeeded for both jobs. No hosted Supabase preview remained. The first run exposed a missing test fixture read grant and a migration number collision. Both fixes are confined to the test setup.

Before release, verify provider recovery and production schema compatibility, rehearse historical links on an isolated copy, and review ambiguous matches. No production change is authorized by this test.
