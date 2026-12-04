# Codex switching review — 2026-12-04

## Scope and source

Reviewed Circle Throw, Dragon Tail, U-Turn, Volt Switch, Parting Shot, Baton Pass, and switch departure/entry reactions against the matching raw descriptions in `docs/implementation/normalized-pending-moves.json` (source: `public/data/move_list.json`). Inspected the V1 resolver and switch reactions, V2 combat/snapshot flow, reserve authorization, and the local voluntary-switching and game-rules notes. No berry-owned files were read for editing or changed.

## Change

`src/engine/core/baton-pass.ts` now treats any independent concentration effect as transferable, alongside the existing explicitly transferable bonuses and conditions. Effects tied to an external target remain excluded because their source/target ownership needs a separate transfer rule. This fixes standalone concentration effects such as Calm Mind being left behind when Baton Pass changes the active Pokémon.

Added `tests/move-switch-authority.test.cjs`. It checks that an invalid reserve is rejected without changing state or spending PP, an unrelated member is denied switching authority, U-Turn spends PP and switches to the stable first eligible reserve, replay gives the same result, and Baton Pass transfers Calm Mind.

## Findings and limits

- **Circle Throw:** The local description requires a melee hit and damage; trainer targets switch only when their trainer has another creature, while a lower-level wild target flees. The direct resolver only requests forced switching on a hit that leaves the target alive and outside a Substitute. V2 switches to a same-team reserve if one exists. V2 currently has no enemy trainer reserve roster or group wild-flee resolution, so those outcomes are not represented.
- **Dragon Tail:** The local description uses a CON save; failure deals damage and forces a trainer switch if another creature is available, or makes a lower-level wild target flee. The resolver gates the forced-switch request on a failed save, no Substitute, and the target surviving damage. V2 has the same enemy reserve and wild-flee limitations as Circle Throw.
- **U-Turn and Volt Switch:** Both request a self-switch after activation without requiring an attack hit, and the V2 command resolves the switch without a second action cost. Focused verification confirms PP debit, departure from the active slot, and deterministic replay. When multiple reserves qualify, V2 currently picks the first ID-sorted reserve automatically.
- **Parting Shot:** The local description requires a WIS save, an immediate user switch regardless of save result, and half damage from the target's next damaging move after a failed save. The support definition requests the user switch unconditionally, and direct and area damage paths apply the penalty. The existing focused batch did not separately execute both save outcomes or the penalty expiry edge.
- **Baton Pass:** The local description transfers status effects, stat changes, Substitute, critical-hit bonuses, AC increases, and optionally concentration. The new assertion verifies transfer of an independent concentration effect. Target-linked concentration and other effects with external ownership remain unsupported pending explicit ownership-transfer semantics; this batch does not claim complete Baton Pass parity.
- **Departure and entry reactions:** The existing switch-reaction test covers Block, Pursuit, Spikes, Stealth Rock, Sticky Web, and Toxic Spikes, including blocked/lethal departure, entry effects, PP and replay. V2 persists a pending choice when a human reaction is required and validates its submitted move. The new test checks unauthorized and invalid voluntary switch commands; it does not add a browser acceptance flow.
- **Reserve authority:** Voluntary `switch` commands validate the chosen reserve and the V2 access layer checks ownership of the active Pokémon. Move-triggered switches do not accept a reserve choice: V2 selects the first eligible reserve automatically. Giving the owner an explicit post-move reserve choice requires a pending switch command/authorization flow and client selection, outside the current resolver-only contract. The automatic choice remains a known authority limitation.

These findings verify the listed paths and edge cases only; they do not establish complete rules parity for any move.

## Verification

- `node tests/move-switch-authority.test.cjs` — passed: invalid reserve rejection, ownership denial, U-Turn PP/action, deterministic reserve choice and replay, and Calm Mind transfer.
- `node tests/move-switch-reactions.test.cjs` — passed: six switch reaction moves, twelve damage tiers, misses, blocked/lethal departure, entry restraint/status, PP and deterministic replay.
- `npx.cmd tsc --noEmit` — passed.
- `git diff --check` — passed; Git reported existing working-copy LF-to-CRLF notices.

## Manual acceptance checklist

- [ ] In a V2 trainer encounter with two eligible reserves, activate U-Turn and Volt Switch on both a hit and a miss; confirm the trainer can select the intended reserve and PP is spent once.
- [ ] Activate Parting Shot against successful and failed WIS saves; confirm the user switches either way, and on failure the target's next damaging direct or area move deals half damage before the penalty expires.
- [ ] Use Baton Pass with Calm Mind, Substitute, a stat increase, a nonvolatile status, and a transferable concentration move; confirm all supported effects land on the selected reserve and no source-owned effect remains attached to the recalled Pokémon.
- [ ] Resolve Circle Throw and Dragon Tail against a trainer party with a reserve, then against a lower-level wild target; confirm forced switch versus flee behavior and verify higher/equal-level wild targets remain.
- [ ] Exercise Block/Pursuit during voluntary and move-triggered departure, then exercise each entry hazard/reaction. Confirm invalid or unauthorized choices leave state and PP unchanged, and replay produces the same transition.
