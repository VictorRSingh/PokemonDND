# Move effect transfer and persistence limits

The integration audit reports move handlers as executable; that does not mean every form of copied or transferred state is supported.

- **Mimic:** Copies a move the target knows into the Mimic slot for the encounter, using that slot's PP and restoring Mimic when the effect ends. It rejects copying a move the user already knows because learned moves do not yet have independent slot identities. It also cannot alter a temporary Transform moveset.
- **Baton Pass:** Carries modeled status, substitute, independent stat changes, and listed standalone timed effects to the selected reserve. Effects with linked owners/targets or bespoke state transfer only when explicitly supported by `baton-pass.ts`; the engine does not generically clone arbitrary modifiers.
- **Spectral Thief:** On a successful hit that reaches the Pokémon, takes positive components from effects represented by `statDeltaFor` and leaves negative components on the target. Positive bespoke effects without a stat-delta mapping are not stolen.
- **Recycle:** With an empty held-item slot, restores recorded consumed berries by applying their berry effect, and restores other recorded items to the held slot. Fling, Natural Gift, Belch, and automatic berry consumption record their item history. Item-removal or destruction effects such as Incinerate do not record an item as recoverable.
- **Sketch:** A successful reaction permanently replaces the Sketch move in the encounter roster and can be used once. Persistent V2 campaign combat writes the replacement to the matching campaign Pokémon's `selected_moves` in the same transaction as the encounter update. Local sandbox and legacy encounters have no campaign roster to update; database-backed acceptance of that transaction remains pending.

Focused engine tests exercise Mimic cleanup and PP, Baton Pass transfer, Spectral Thief positive/negative stat handling, Recycle timing and restoration, and Sketch's one-use replacement. The campaign writeback path is source-reviewed but has no dedicated database integration fixture in this checkout.
