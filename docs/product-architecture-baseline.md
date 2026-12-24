# Golf Recon product architecture baseline
Date: 2026-12-20. Product owner: Michael Sweeney.
Status: approved conceptual direction; implementation, schema and detailed UX remain subject to review. This document supersedes the mandatory Platoon parent constraints in golfrecon-model.md for future architecture, not the current implementation or stabilization tests.

## Vision
A modular golf platform for personal performance, permanent groups, independent golf trips, flexible competitions, live scoring and professional publications. My Time is a reference customer, not a hardcoded product dependency. Group TW is a second reference scenario: 12 golfers including an existing My Time member, without a Platoon.

## Approved requirements
| ID | Requirement |
|---|---|
| ID-01 | One universal golfer identity across personal history, groups and events. Invitations link verified existing identities, never names alone. |
| ID-02 | Support guests and later verified account claiming without duplicating rounds. |
| ARC-01 | Platoons are persistent groups; Campaigns are independent trips/events with optional Platoon association. Wars and Missions may exist independently. |
| ARC-02 | Separate golf schedule (scheduled play instances) from competition schedule and scoring. Scheduled play may have no competition or multiple competitions. |
| RND-01 | One permanent Round per golfer per actual individual round played, regardless of source or competition. Multiple competitions reference the same record. |
| RND-02 | Personal-first and event-first entry reconcile via stable identities and explicit links. Ambiguous matches and conflicting scores require confirmation; preserve provenance and unknown vs zero. |
| RND-03 | Archiving events must not delete personal history. Group records include only eligible linked play, not all members' personal rounds. |
| RND-04 | Support planned and partial hole counts, including 12 and 18; team-only scramble scores must not contaminate individual statistics. |
| CAM-01 | Guided editable Campaign setup: details/branding, participants/invitations, golf schedule, competitions, logistics, review/publish. |
| CAM-02 | Schedule supports courses, dates, tees, tee times and pairings. Logistics may include lodging, transport, meals, expenses and itinerary. |
| CAM-03 | Campaign lifecycle: planning, pre-trip, active, completed, archived, repeat. Clone configuration without historical scores. |
| CMP-01 | Independent configurable competition engine with overlapping competitions, selected participants and eligible play instances, individual/team formats, gross/net scoring, handicap allowances and tiebreakers. |
| CMP-02 | Support stroke play, Stableford, match play, skins, best ball, scramble and custom points through validated format-specific rules. |
| CMP-03 | Teams can change between Missions; competition handicap snapshots and official locked results supported. Corrections recalculate eligible unlocked results; locked-result correction workflow requires design. |
| CMP-04 | Reusable competition templates and cloning of Wars/Missions without scores. |
| LIVE-01 | Support live individual and group scoring, manual entry, organizer entry, photo extraction and supported external imports. |
| LIVE-02 | Reconcile subsequent detailed scorecards with existing rounds, enrich statistics without duplicates; show live standings across competitions. |
| PUB-01 | Independent Publishing Center consumes shared Campaign, golfer, schedule and competition data. Pre-trip booklet is a core deliverable. |
| PUB-02 | Guided booklet builder with standard optional, editable, reorderable sections, branding themes, section-level generation and approval. |
| PUB-03 | Saved drafts, version history, section regeneration and immutable published snapshots; digital and print-ready PDF output. |
| PUB-04 | AI-assisted profiles, previews, course research, strategy, predictions, recaps and historical analysis; label uncertainty, use authorized data and imagery. |
| PUB-05 | Extend shared publishing to announcements, questionnaires, flyers, yardage guides, daily reports, final reports, certificates and annual reviews. |

## Conceptual modules and relationships
My Game; Platoons; Campaigns; Competition Engine (Wars/Missions); Live Golf; Publishing Center. Shared services: identity, permissions, course data, reconciliation, AI and database. Use durable IDs and explicit links; no mandatory Platoon ownership for events. Separate actual play, personal Round facts, team scorecards and competition results. Exact cardinalities, access controls, storage and migration design remain open. Existing database naming stays intact until migration is approved and tested.

## Booklet reference outline
Cover; welcome/trip overview; itinerary; player profiles; competition formats; tournament preview; course previews; optional hole-by-hole yardage guide; historical records; scorecards and notes. Themes: classic championship, tactical, modern magazine, custom branding. Workflow: configure Campaign, select sections/theme, collect missing data, generate draft, review/edit/approve, publish. My Time 2027 booklet is the design reference; Group TW should also be able to create a short guide. Course data and imagery availability/licensing are dependencies. Personal stats sharing requires explicit permissions.

## Acceptance scenarios (future verification)
- My Time permanent Platoon runs a Campaign with 18-hole and 12-hole competitions; Group TW runs an independent Campaign with 12 golfers including the same Michael identity.
- Michael plays four TW rounds; each appears once in My Game, and only in eligible TW competitions, not automatically in My Time group results.
- One Friday scorecard feeds gross/net championships, team best ball and skins; correction updates eligible results without duplicate rounds.
- Live/group entry followed by detailed import enriches the same record; ambiguous identity or score conflicts require review.
- Casual Round, standalone Mission, standalone War and Campaign without Platoon all work.
- Team-only scramble does not create false individual scores.
- Clone trip configuration without historical scores; publish booklet, then change tee time without mutating published snapshot.
- Verify isolation between groups, guest claiming, authorized score edits, private statistics, archive/restore and concurrent saves.

## Proposed roadmap (sequence not yet formally approved)
1. Finish existing Mission/Round stabilization, historical reconciliation, backup restore and release verification.
2. Baseline architecture, identity/permissions, schema, interfaces and acceptance tests.
3. Universal identity and invitations.
4. Campaign Engine.
5. Competition Engine.
6. Publishing Center.
7. Expanded Live Golf and eventual GPS.
8. Commercial readiness: onboarding, security, costs, subscriptions and independent customer testing.

## Decision log
2026-12-20: approved independent Campaigns, universal golfer identity, sacred Round, schedule/competition separation, reusable templates, live scoring and reconciliation, guided booklet builder and modular publishing. Detailed UI mockups and sample TW schedules are illustrative. Development can be managed in ChatGPT where tools permit; Cursor/Codex are optional.
## Release guardrails
Documentation only; no authorization to implement, migrate, deploy or alter production data. Existing mission-stabilization.md remains the authority for current stabilization gates. Deferred 12-hole Mission support remains deferred for current stabilization, not removed from future requirements. Next design session: accounts, invitations, roles, permissions and cross-group data sharing. Review and reconcile older model document before implementation.
