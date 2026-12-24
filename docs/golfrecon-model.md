# GolfRecon vocabulary and proposed structure

Use the same five names in screens, tests, design discussions and documentation. Keep existing database names behind a mapping until migration is tested.

| Term | Meaning | Relationship |
| --- | --- | --- |
| Platoon | Year-round golf group | Has many Campaigns, Wars and Missions. Seasons filter results without resetting membership. |
| Campaign | Golf trip and its materials | Belongs to one Platoon. Can collect pre-round reports, booklets, scoreboard designs and multiple Wars. |
| War | Tournament | Belongs to one Platoon and optionally a Campaign. Has its own rules, standings and Missions. |
| Mission | Shared instance of play | Belongs to one Platoon. Can be standalone or in a War. Direct Campaign placement without a War is proposed. |
| Round | One golfer's permanent record of play | May exist independently. A Mission links to one Round per participating golfer. |

## Design constraints

- A golfer can start a Round personally before the Mission is created. A Mission can also create a Round first. Both paths enrich the same golfiq_rounds.id. Use a stable golfer identity, never a display name or score, in the link. Preserve unknown values separately from zero.
- Give every Campaign, War and Mission its own durable ID. Model a Campaign's materials as references with their own versions. Use foreign keys scoped to the same Platoon. If a Mission is in a War, derive the Campaign through the War. Do not store contradictory parents.
- Separate Mission results and War scoring from personal Round facts. Correcting points must never create a new Round. Archiving a Campaign, War or Mission must never cascade into personal history.
- Preserve planned hole count separately from the number of holes captured so far. Validate a Campaign with one 18-hole War and one 12-hole War, alongside a standalone War, a standalone Mission and an independent Round.
- Introduce explicit Mission-to-Round links and reconcile older source keys in staging before migrating. Report uncertain matches for review. The current branch still uses Mission source keys and the legacy War tag. Campaign persistence and screens are future work.
