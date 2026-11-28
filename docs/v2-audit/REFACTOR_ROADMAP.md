# Proposed staged refactor roadmap

The audit is the current gate. Each stage is a separate scope for approval. Existing in-flight battles and personal records are compatibility fixtures throughout.

| Stage | Scope and dependency | Acceptance gate |
| --- | --- | --- |
| 0 · Review audit | Correlate B01 with the actual incident's campaign play mode, exact UUID URL, response status and lobby shape using an isolated setup. Verify applied phase migrations on a disposable copy only if approved. | Approve a narrow routing and preparation implementation scope. Record any multiplayer reproduction separately. |
| 1 · Persistent entry and preparation | Fix explicit saved-route bootstrap and replace sandbox fallthrough with explicit persisted solo/multiplayer surfaces. Preserve old URLs, membership validation and archive visibility. Does not depend on v2 game rules or schema. | POST 201 → saved UUID → persisted prep → server start. Direct link, refresh, Back/Forward, errors, paused campaign, no active team, old null lobby, archive, unauthorized account and sandbox cases. Two authorized profiles confirm independent teams and readiness. |
| 2 · Pokémon-only combat | Approve v2 scheduler, deployment/reentry and reserve/replacement rulings. Introduce model compatibility before writing Pokémon-only snapshots. Depends on vetted migration lineage and stage 1 entry. | No trainer token, initiative or direct actions. Independent actor budgets, team limit, larger sides, same-round exploit rejection, deterministic hybrid dice, PP/reactions and v1 results/recovery fixtures. |
| 3 · Campaign adventure foundation | Add progression through world, optional chapters, scene and optional battle. Resolve authoritative Continue and campaign policy defaults. Depends on typed lifecycle and approved additive data design. | Solo and multiplayer resume every phase after refresh. Travel together, local actions, world persistence, prebuilt/custom regions, random and initiated encounters, journal and no-LLM exploration. |
| 4 · Campaign ownership and outcomes | Add fresh acquisition, team/storage, skill checks, capture, economy, battle consequences, rewards and evolution. Depends on policy and ledger decisions and reliable battle outcome/participation facts. | Compare personal versus campaign rows. Enforce six travelling slots, no duplicate capture/trade/rewards, configurable shared storage permissions enforced on each operation, correct XP by role and policy, automatic level and consented evolution, default recovery and explicit permanent death. |
| 5 · Multiplayer continuity and DM | Add presence & recovery, persisted pending reactions/rolls, voting, safe DM handoff, consent and authoritative late join. Begin interface design during earlier stages, integrate with approved world and battle boundaries. | Two clients exercise role changes, timeouts, ties, reconnect, disconnect policy, consent, safe mode transitions and version races. Profile payload and command latency at agreed party size. |
| 6 · Checkpoints and release | Add approved checkpoint semantics with settled-effects guard. Finish player shell and role-restricted DM Studio. Depends on world, identity, economy and pending-command contracts. | Restore under permitted conditions, block unsafe restore after trade/capture/reward, compare legacy history, run mobile and keyboard journeys and disposable DB migration rehearse/rollback. Obtain deployment approval separately. |

## Manual acceptance for the first implementation gate

- In a disposable solo campaign with a usable roster, create from HQ and Battle encounters, inspect the saved ID, reload and launch using persisted preparation. Verify an exact direct link and browser navigation.
- Repeat as a GM and player in two independent authenticated profiles. Verify shared setup, readiness, role-gated start and exact encounter identity.
- Verify absent and invalid IDs, rejected reads, campaign pause, archived preparation, old results and known null-lobby fixtures. Check that persistent preparation offers no local Begin encounter flow.
- Open explicit Sandbox and use a local battle. Check that local state cannot write into any campaign encounter.
- Confirm no changes to historical/active v1 snapshots, source data or user-owned records as a side effect of navigation.

See [verification and blockers](ARCHITECTURE_AUDIT.md) and [routing cases](BUG_REGISTER.md). This audit does not clear the previously pending authenticated UX.9 or Phase 7E acceptance.

## RF.1 review status

Stage 1 is implemented locally and awaits review and authenticated acceptance. The evidence and manual checklist are in [Testing](../TESTING.md#rf1-baseline-stabilization). Stage 2 has not begun.
