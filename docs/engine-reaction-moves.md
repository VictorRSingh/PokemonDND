# Phase 5.9.6 — Expanded reaction moves

Opportunity attacks require a supported melee move with a timing of 1 action. Struggle is permitted in its melee mode. Added Pound, Peck, Wing Attack and Cut using the canonical move damage progression. These moves are also available for ordinary actions. Pokémon reach is derived from species size (5 feet through Large, 10 feet for Huge/Gargantuan); contradictory supplied reach is rejected. Trainer reach remains caller-supplied and trainer reaction execution is not implemented. Unsupported moves with additional effects remain manual. The path API retains its existing arguments and now accepts movePower and manualSleep on reaction choices.

Validation: all 13 engine regression suites passed against the uploaded data. Full application compilation was not run. Baseline reconstructed from prior uploaded patches.

## Move reaction windows

Counter and Struggle Bug are offered after a confirmed melee hit. Each makes its own melee attack roll using the reacting Pokémon's recommended Move Power, then applies the handbook's fixed type and level-band damage dice plus MOVE damage on a hit. Counter is marked as an opportunity attack in the compiled handbook rule. Both spend one reaction and one PP, and deterministic encounter RNG records their attack and damage rolls.

Crafty Shield is offered after a move has proposed a status condition and before the condition is applied. The recipient or an allied Pokémon within 5 feet can choose it; a selection cancels the proposed condition and spends one reaction and PP. The implementation checks save-based status moves, direct attack status riders and area status effects.

Focused verification: `node tests/move-simple-reactions.test.cjs` covers Counter and Struggle Bug at levels 1, 5, 10 and 17, Crafty Shield against a save-based status move and a direct attack rider, costs, cancellation, and deterministic replay.

Metal Burst is offered before incoming damage is applied, only for a damaging melee hit. It makes a disadvantaged melee attack; a hit returns the incoming damage amount as Steel damage, capped at five times the user's level, with Steel effectiveness and target defenses applied. The incoming hit still resolves. It spends one reaction and PP, and its attack roll is replayable.

Focused verification: `node tests/move-hit-damage-reactions.test.cjs` covers the melee trigger, ranged exclusion, hit, capped Steel retaliation, costs, and deterministic replay.

Attract is offered when a damage roll with dice is proposed against its user. The attacker makes a CHA save against the user's Move DC; on a failure, the damage dice are rolled again and the lower post-defense result is used. A successful save or decline leaves the original damage intact. The reaction and PP are spent only when selected.

Focused verification: `node tests/move-attract-reaction.test.cjs` covers failed/successful saves, selected and declined reactions, lower damage, costs, and deterministic replay.
