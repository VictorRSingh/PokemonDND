# Architectural decisions

## Combat compatibility and multiplayer transport

- Keep saved V1 encounters readable and playable while new saved encounters use V2. Any retirement needs a compatibility plan for saved snapshots and continued sandbox support.
- Keep authenticated REST commands authoritative for campaign state. Use Socket.IO for revision notices and world presence, with bounded disconnect recovery. See [MP2 integration](implementation/MP2-Realtime-Integration.md).
- Use the [DS1 contract](implementation/DS1-Frontend-Contract.md) as design input for a separate backend. The current runtime remains Next.js and Socket.IO.

These decisions apply to the local application. Implementation evidence is linked through [Architecture](ARCHITECTURE.md) and [Project state](PROJECT_STATE.md).

| Decision | Verified implementation | Open design or delivery question |
| --- | --- | --- |
| Independent personal and campaign records | A campaign import copies the trainer and Pokémon into campaign tables. Campaign membership changes leave personal ownership intact. | Define what happens to the campaign copy on rejoin, re-import or ownership transfer. |
| Campaign progression stays isolated | Encounter combat changes the encounter snapshot. Completion records history. Campaign data has no automatic export to personal records. | Define persistent campaign HP, XP, PP and inventory, recovery rules, and exactly-once rewards. |
| Human, assisted and automated DMs | Campaign settings represent all three modes. Human and assisted modes recognize DM members. Automated mode disables human DM roles and can run enemy AI. Mode changes enforce membership and owner constraints. | Define how assistance differs from human play and how changing mode interacts with an active encounter. |
| DM can also play | Independent DM and player flags allow both roles. Owner can opt into trainer participation and must play in automated campaigns. | Specify when a dual-role person is acting as a player versus adjudicating. |
| Membership and late joining | Invitations, active membership, capacity, leave/remove/restore and late-join settings exist. Join and restore check the campaign start timestamp. | Select the event that sets the campaign start timestamp. Define roster and active encounter behavior for late arrivals and returning members. |
| Individual combatant initiative | New multiplayer encounters enforce individual initiative. Local sandbox also exposes group initiative. | Verify trainer timing and how switching affects initiative under tabletop rules. |
| Persistent encounters | Server snapshots, version checks, transactional events and completion history support recovery. | Define event retention, snapshot compatibility and in-progress prompt recovery. |
| Configurable Pokémon control | Multiplayer binds roster combatants to membership. Human/assisted managers can control enemies and explicitly override allied ownership. | Define delegation, disconnect and role-change recovery, and additional control modes. |
| Server-side authorization | Session identity, active membership, role and record ownership are checked server-side. The combat core validates turn and action eligibility. | Agree on visibility of roster/combat details and verify the access matrix end to end. |
| Campaign difficulty and encounter override | AI reads campaign difficulty as a fallback and honors an explicit encounter setting. Custom campaign difficulty maps to normal in the current service. | Decide custom difficulty semantics and which other settings should update during an encounter. |
| Multiplayer readiness and ownership | Readiness is stored by member, allied selection is scoped to the player, edits reset readiness and a manager starts after registered trainers are ready. | Define membership reconciliation and handoff when the roster changes or a client disconnects. |

The roster policy currently exposes DM approval in human/assisted settings while the import service permits only unrestricted imports. Approval criteria, requester/reviewer actions and audit history remain open.

### UX.8 encounter ownership and removal

Server ownership uses the authenticated user and `campaign_encounters.created_by` within the active campaign management policy. Owning the campaign does not confer ownership of every encounter. Cancellation is the existing versioned termination path.

| Encounter context | Removal behavior |
| --- | --- |
| Owned preparation | Unavailable pending durable removal |
| Owned cancelled or completed encounter | Unavailable pending history-preserving archival |
| Active or paused encounter | Blocked |
| Finalization or state/version uncertainty | Blocked |
| Other creator, wrong campaign or ordinary player | Unavailable, with no executable removal operation |

The current schema lacks an archive flag or equivalent retained-record mechanism. Deleting an encounter cascades into its event rows, and detailed results depend on its saved snapshot. No removal handler is exposed. A separately approved design can add an archive timestamp and actor, enforce creator and active management authorization under campaign-first locking, reject stale versions, and filter management lists while preserving journal and direct results. Verify idempotency, concurrent start and finalization, and preservation of progression, resources, roster and event records.

Campaign mode or difficulty changes while any encounter is active or paused are rejected in the campaign settings transaction. Setup overrides retain their own versioned scope and inherit campaign difficulty by default.

### UX.8.1 archive and restore decision

This approved migration resolves the UX.8 removal blocker described above. The database lifecycle still uses setup, active, paused and completed. Cancelled preparations are represented by the existing terminated result and empty initiative.

| Encounter context | Archive or restore |
| --- | --- |
| Owned preparation | Archive and restore permitted with management permission |
| Owned completion or cancelled preparation | Archive and restore permitted. Existing journal and result links remain available |
| Active or paused | Blocked |
| Finalizing, inconsistent or unsupported lifecycle | Blocked. Finalization is serialized by the campaign and encounter locks |
| Another creator, unprovable creator, wrong campaign or missing membership | Denied |

A normal restore clears the archive metadata and preserves all saved setup, including readiness. The next start uses the normal authorization and readiness checks. The archive timestamp remains when an actor reference is cleared by account deletion. Creator ownership retains its existing policy.

### UX.9 presentation and polling

A direct saved Battle returns to Battle encounters. Explicit sandbox entry remains separate. Map fit uses the measured width and height rather than a minimum tile dimension that overflows compact layouts. The player can zoom within the scrollable map. Remote Battle polling allows a single in-flight read while preserving the one-second healthy polling interval and existing server authority. Battle Settings uses the shared labelled native dialog. Incoming replay dice can take focus when a recorded roll arrives.

## RF.1 saved encounter compatibility

Saved encounter identity comes from the existing encounter query parameter. Bare battle URLs expose recovery choices and the explicit sandbox route stays local. Creation recovery keeps the existing no-blind-retry flow. Failed or uncertain saved writes reconcile through GET before another command is accepted.

Treat missing lobby on a multiplayer record as incompatible with play. Preserve authorized reads and existing archive semantics without deriving ownership or readiness from the snapshot. Treat inactive campaigns as read-only in the saved battle UI. Existing lifecycle policies remain server-enforced. Keep optimistic revisions internal to preparation, preserve historical rows, and schedule no migration for RF.1.

## RF.1.1 development identity

Development sign-in is opt-in, loopback-only and bound to the existing dev-test-trainer-001 user. It creates a database session without creating a user, a Discord account link or campaign membership. Use separate browser profiles for the owner and Test Trainer. Normal campaign and encounter authorization applies to both.

Leave the campaign start timestamp and late-join activation point to the campaign lifecycle refactor. An ongoing campaign without startedAt still has the existing enforcement gap.

## RF.2 Checkpoint A approval

The owner approved the immutable encounter model discriminator in JSONB, distinct from the optimistic revision. Preserve v1 snapshots without backfill or schema changes. First entries roll once and reentry retains initiative. Mid-battle entry waits until the next round for turns and reactions. Round-one voluntary switching costs the outgoing action, and fainted replacement is free. Prefer a legal vacated tile. Otherwise use an eligible position selected by the owner or authorized DM, with deterministic automated placement and a safe pending state when blocked. Additional deployment defaults off and costs an active Pokémon's action. Bag access defaults off pending authoritative inventory. Preserve six selected travelling Pokémon per trainer and existing collections. Keep ordinary v2 creation gated until integration acceptance. [Accepted contract](implementation/RF2A-Versioned-Combat-Checkpoint.md)

### RF.2 accepted creation default

After owner-reported solo and multiplayer manual acceptance, the owner approved model 2 for every newly created persistent encounter. This supersedes the temporary development opt-in and the proposed per-campaign rollout preference. The server chooses model 2 under the normal campaign creation policy. Existing model tags, revisions and historical results retain their original contract. Test Trainer sign-in continues to require its own development and loopback gates.

Human reaction decisions use explicit, logged GM override. Automated opponents use their server-side reaction planner during player movement. Durable human handoff and participant continuity belong to B03. Physical-only dice require a human to resolve turns. Use digital or hybrid dice with automated opponents. [Checkpoint C](implementation/RF2C-Integrated-Combat-Checkpoint.md)

## RF.3 Checkpoint A approval and B implementation

The owner approved the campaign-first locking, lifecycle, additive storage and compatibility contracts. The first successful Begin Adventure or authorized direct battle launch records the campaign start. Legacy prior play closes configured admission without assigning a date when none is known. Existing active membership is independent of late joining. The world's revision and receipts are separate from encounter snapshots. Published regions and definitions are immutable and the running visit pins the authored version. A manager controls shared travel in this checkpoint. A human or assisted GM resolves free text and adjudicates skill modifiers where the trainer sheet supplies no authoritative stat. [Accepted design](implementation/RF3A-Campaign-Lifecycle-Checkpoint.md) · [Implementation](implementation/RF3B-Campaign-Adventure-Checkpoint.md)

### Checkpoint B owner acceptance

The owner approved deferring manual dice in automated adventures to RF.5. G07 stays approved and partial across gameplay. Encounter hybrid and human/assisted adventure rulings retain their accepted scope.

### RF.3 Checkpoint C generation defaults

Checkpoint C uses manager-authored eligible pools, one opponent and a clearing by default, with campaign difficulty inherited by the existing engine. Custom templates can choose one to three opponents and a difficulty or map preset. Random discovery is opt-in on travel into an eligible scene. Cancellations and other non-victory outcomes release the world cursor and record the result. The demonstration uses an optional victory objective. G07 automated adventure manual dice remains assigned to RF.5.

## RF.4 Checkpoint A approval

The owner approved the RF.4 ownership and progression architecture and D1–D14 with explicit gameplay decisions. The original Generation I–VII handbook and the Pokémon-only adaptations must be verified before enabling numerical writers. [Approved policies and gate](implementation/RF4A-Progression-Design-Checkpoint.md#owner-approval)
