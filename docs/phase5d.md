# Phase 5D · December 24, 2026 ET

Read-only preflight and an in-memory projection using de-identified row numbers. This does not certify provider restore, database writes or signed-in display behavior. Keep production changes on hold. No player data or result rows belong in source control.

The projection hid only the legacy championship card after checking the Mission identifier and seed marker, source, linked receipt, zero gross and absence of scores. Preserve the championship, its results and all original receipts. A receipt references the course listing, so filter it from selectors instead of deleting the course.

Six unlinked receipts had unique owner, date, gross, net and tee matches with 18 distinct numbered scores. Their putting counts agreed on 108 holes. Their course IDs were missing and five names require alias review. Projected secondary associations preserved primary links. Reapplying the projection changed nothing and clearing it recovered the starting summary. Keep both repeated-date pairs pending and the different-course outings separate.

Require an isolated provider restore and a comparison of private IDs, ownership, counts, permissions, links, scoring, history and photos before any historical write. Verify reader behavior and standings after applying the proposed exclusions and links in staging. Obtain separate authorization for production cleanup.

## Physical restore and rollback · December 24, 2026

The owner created a separate recovery project from the completed 08:09:45 UTC physical backup. Both projects reported healthy. Before migration the public schema, policies, grants, indexes, row security flags and auth user IDs matched. Round data including IDs matched after excluding update timestamps. Putting data matched after excluding row IDs and update timestamps. Production had more recent updates including Mission notes, group posts, guest information and motto. Preserve current production data. No production changes were made.

On the isolated copy only, applied v7, v8 and v9. Confirmed the service role could call the new writer and the authenticated role could not. Exercised archive, secondary receipt associations, duplicate requests with new keys, archived replay and rollback. The projected cleanup hid one summary and left scored holes and gross totals intact. Six extra associations retained all 108 putting records. A second pass added zero links. All six fresh-key duplicate attempts failed safely. No ambiguous outing was merged.

After transaction rollback all 20 original public tables matched their pre-test row fingerprints excluding the two new migration columns. No archives, aliases or change records remained. Schema additions stayed on the disposable copy. This verifies database recovery only. No signed-in application ran against the copy. Course selector filtering, secondary-source readers, legacy replay and deployment compatibility still need review before production. No approval for historical writes is implied.
