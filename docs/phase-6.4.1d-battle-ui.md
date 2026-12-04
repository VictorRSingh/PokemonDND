# Phase 6.4.1d — Battle presentation
Desktop three-column arena, responsive stacked layout, centered translucent dice overlay, automatic dismissal and skip, action-linked roll history cleared on reset. The Pokémon-only HUD exposes persisted reaction offers, move replacement choices, wild escape progress, multi-target selection, and reserve switching through the same validated commands used by the saved encounter API. Move cards and combat conditions identify a charge that is building, a charge ready for release, and automatically scheduled Doom Desire and Wish effects. Engine rules are unchanged.

Manual acceptance checklist:

- [ ] Resolve a reaction prompt in both local sandbox and saved V2 combat; confirm a selected response or decline continues the original action.
- [ ] Charge a move, inspect its `Charging` state, then release it on the permitted turn and confirm it is labeled `Ready to release`.
- [ ] Queue Doom Desire or Wish and confirm the target, scheduled timing, and automatic resolution are visible in combat conditions.
- [ ] Choose ordered targets for a multi-target move and confirm the submitted target list matches the selectors.
- [ ] Make three team escape successes, then use the wild escape action; confirm a failed or interrupted attempt follows the server result.
- [ ] Choose a reserve after a move requests replacement; verify same-team options, Stay, and server validation.
- [ ] Confirm saved combat remains Pokémon-only, without trainer combatants or trainer-action controls.

Automated verification: `npx tsc --noEmit --incremental false`, `node tests/rf2b-v2-combat.test.cjs`, `node tests/wild-escape-settlement.test.cjs`, `node tests/move-multi-target-selection.test.cjs`, and `node tests/move-charge-release.test.cjs`. `tests/combat-hud.browser.cjs` requires a local HTTP listener; this restricted environment rejects that bind with `EPERM`, so browser acceptance remains unverified here.
