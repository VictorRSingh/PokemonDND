# Charge and release worker report

Branch: `feat/move-charge`

## Result

No assigned move was registered or marked verified. The checkout has a one-off `charge` concentration modifier used by Charge, but it does not provide the stored activation/release lifecycle needed by the assigned moves. Registering a move against that one-off state would leave PP debit, next-own-turn readiness, cancellation, or release action legality incomplete. The normalized catalog confirms this gap through the `charge-release` capability (15 current pending moves; `charge-release-area` for area releases).

The states worker's assignment (`states.md`) explicitly owns raised/untargetable state and asks charge workers to integrate against its state contract. Fly, Bounce, Dig, Dive, Phantom Force, Shadow Force and Sky Drop therefore remain blocked on that contract as well as generic release scheduling. This worker did not create a competing state system.

## Exact assigned IDs

Completed: none.

Pending: `beak-blast`, `bide`, `bounce`, `dig`, `dive`, `doom-desire`, `fly`, `focus-punch`, `freeze-shock`, `future-sight`, `ice-burn`, `outrage`, `phantom-force`, `razor-wind`, `shadow-force`, `shell-trap`, `skull-bash`, `sky-attack`, `sky-drop`, `solar-beam`, `solar-blade`, `swords-dance`, `vital-throw`, `wish`.

## Integration contract and paths

- Generic charge/release scheduling must be serializable in `src/engine/core/types.ts`, validated by `src/engine/core/v2/snapshot.ts`, and advanced/cancelled through the authoritative `src/engine/core/battle.ts` turn and command paths shared with the sandbox.
- The activation record needs move ID, actor ID (implicit in owning combatant), readiness turn, concentration/interruption behavior, and release mode. Activation spends PP once; release spends the legal release action but no second PP. Invalid, early, late, cancelled, or unavailable releases must fail without partial state mutation. Deterministic dice state must replay from the persisted snapshot.
- Static move routing belongs in `src/engine/core/moves/MoveManager.ts` and existing direct/area/support resolvers. A ready release must route to the assigned move's actual handler, not re-run activation. Optional delayed releases need a separately explicit timing rule.
- The states worker should expose its own enter/leave state contract and legal-target exceptions before integrating the seven underground/airborne/vanishing moves. No changes to another worker's assignment were made here.

## Dependencies and next steps

The generic lifecycle is the prerequisite for concentration charges and optional delayed releases. Raised, grounded, untargetable, legal-placement and move-specific interruption rules are additional prerequisites for `bounce`, `dig`, `dive`, `fly`, `phantom-force`, `shadow-force` and `sky-drop`. Delayed targeting and event sequencing are also needed for `doom-desire`, `future-sight` and `wish`; counter/retaliation timing is needed for `bide` and `shell-trap`; multi-turn forced continuation is needed for `outrage`. These behaviors were left pending rather than approximated.

## Verification and commit

- `node scripts/inspect-normalized-pending-moves.cjs --summary` — PASS; source hashes validated and catalog reports 177 current pending moves at this checkout.
- `git diff --check` — PASS.
- No gameplay files or manifests changed, so no move, engine, V2, phase, TypeScript, or parity results are claimed.
- Commit: recorded after local validation.

Manual acceptance: none; no executable behavior changed.
