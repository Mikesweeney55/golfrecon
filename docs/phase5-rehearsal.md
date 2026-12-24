# Phase 5 morning report · December 22, 2026

**Hold production and historical changes.** Synthetic rehearsal passed. No live database, credentials, customer files, deployment or provider restore used.

Run `node scripts/phase5-rehearsal.mjs` from this branch with Node 24. Tested twice with 24.24.0 on stabilization base a788894. The script exercises the browser module and extracted Edge seed handler with fake database calls. In-memory SQLite models a proposed reconciliation overlay. It does not execute PostgreSQL, the candidate SQL, deployed functions or a signed-in UI.

| Synthetic state | Visible cards | Gross entries | Gross sum | Net sum | Scored holes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before | 16 | 14 | 1134 | 1230 | 216 |
| Plaque excluded, pairs pending | 15 | 14 | 1134 | 980 | 216 |
| Only if both pairs independently confirmed | 13 | 12 | 972 | 840 | 216 |

- The plaque disappears from personal cards and their derived course list. Preserve the event and points. Cup totals remained 16 and 12. War points remained 10 and 5 with net totals 142 and 140. A physical course catalog still needs reference checks and explicit filtering.
- Retain both played dates and courses. Keep the empty card flagged on the second date. A shared event is a hypothesis. Neither same-day grouping nor a similar title proves identity.
- Review the course alias and tee disagreement separately. Only the hypothetical approved scenario redirects the summary sources to the detailed IDs. No record is deleted. Verify golfer, outing, tee, source provenance, totals and all conflicting fields privately first.
- Six extra receipts resolve to existing Mission cards. All primary IDs, Round IDs, source keys, 108 numbered scores and 108 putting rows survived. Wrong owner, wrong tee, swapped hole scores and multiple exact candidates stayed unresolved.
- Replay plus rerun made zero writes. Sorted row snapshots matched across two runs. SHA-256 prefixes were 4b7838e0f55c06e3 pending and 2f2019c1524f6d8a approved. Normal rollback, forced foreign-key failure and guarded post-commit undo returned e91f07401245c377. Undo refused intervening drift. These are logical snapshots, not provider backups.

## Release gates

1. In a separate offline probe, the main branch group writer accepted a stale net-only aggregate and attempted one 18-hole Round with zero scores after course resolution. Deployment parity is unknown. The stabilization browser and server blocked the known ID and tag while allowing ordinary net-only play. Renamed or unmarked aggregates still need explicit result-only classification. Reject them before course creation in every entry path.
2. Review docs/phase5-read-only.sql as candidate discovery only. It can miss an event spanning different dates. It does not prove course or tee identity, reject all repeated hole numbers, or account for secondary links. Check all 18 positions, ownership, scope and unique matches. Compare both receipts and putting values before linking. Never double-count details.
3. Implement durable owner-scoped source resolution in both writers before any repair. Resolve primary and secondary receipts, legacy fingerprints, redirects and exclusions before insert or update. Ensure fresh request IDs and stale clients cannot recreate hidden records. Enforce uniqueness and ownership in PostgreSQL. Preserve immutable before-images, batch versions and original imports. Test atomicity and retries including separate putting writes.
4. Stage compatible revision, archive, history, source-link and Round RPC migrations first. Verify grants and row policies. Release the shared writer, platoon-import, golfiq-import and matching cache-versioned browser together. Include course selectors, personal stats and standings readers. The main trigger workflow alone is insufficient. Verify two devices, interrupted saves, replay, UI reload and rollback in isolated staging. Keep guards active through any undo. Reverting Git alone cannot repair data.
5. Separately verify provider backup completion, coverage and recovery timestamp. With separate authorization, restore into an isolated destination with outbound integrations disabled. Compare schema, grants, counts, IDs, links, history, scoring and standings against a private manifest. Independently back up and restore storage objects and verify checksums and photo access. Record recovery time and data-loss window. Require explicit approval before historical work.

12-hole work remains deferred. No new support claimed.
