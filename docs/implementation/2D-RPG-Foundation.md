# 2D RPG foundation — checkpoint 2026-12-01

Branch feat/2d-rpg-overhaul, merged baseline 397354a. Development worktree /home/victor/AI/evaluations/pokemondnd-2d. Production checkout and database untouched. No push or deployment.

## Baseline
- Corrected existing RF.4 HP arithmetic to use numerical gain; updated outdated collection query mock. TypeScript, collection, 14 engine suites, RF.2 V1/V2, adventure, preparation pass.
- Disposable PostgreSQL RF.3 upgrade/rollback/backup restore passed. RF.4 smoke test clean migration, legacy data and scope backfill, rollback, foreign-key denial passed. Full authenticated RF.4/browser and reward acceptance pending. Numerical rule adapters remain disabled pending rule verification.
- No production migration.

## Isolated PMDM evaluation and assets
- PMDM at ff6172e8c81a6a1c95c341750becb801a5a12289 in /home/victor/AI/evaluations/pmdm. English default, English/French options, build and headless validation pass. Existing language preferences and device-language selection may override default; editor French localization and interactive review pending.
- SpriteCollab pinned at 167d284a0b3a747110fe955b5eadf06568d73974. Sample /home/victor/AI/evaluations/spritecollab-sample: 124 files, SHA256 manifest, source license and credit logs. Eevee sprites imported to /home/victor/AI/evaluations/asset-import-sandbox with 1024x1024 atlas; 16 existing portraits packed in 20 emotion slots. Missing slots remain transparent. Original 4-cell 16px test town tilesheet imported. Dungeon format tests previously passed; Project Pokémon gallery import not verified (403 from web fetch, and raw rip rights unresolved).
- SpriteCollab contribution license CC BY-NC 4.0, Pokémon underlying IP remains separate. Preserve creator attribution and mark modifications. Upstream PMDM LICENSE is MIT while README/package specify Apache-2.0; obtain clarification before adopting/distributing code. Demo artwork not cleared for redistribution. No upstream code/art copied into DND repository.
- Asset sync should be revision-pinned, checksummed, and cached separately; test missing forms/animations/credits before bulk acquisition.

## Bridge
Renderer-neutral src/lib/world-adventure-bridge.ts maps visible travel, choice, discovery and preparation intents onto existing revisioned DND commands; follows persisted battle IDs. Local role/state gates are UX checks only; server permissions, idempotency, and combat remain authoritative. Unit test passes. No Phaser/PMDM wiring or actual world traversal yet. No playable trainer: Pokemon alone control movement/combat, trainer is a roster container.

## Next
Interactive English preview; confirm licensing and artist credits; test existing RF.4 authenticated suite in isolated browser+DB; map editor/export; integrate renderer with bridge and actual API in a sandbox, then Bellwater HUD and multiplayer. Approved mockup PNGs still need transfer; existing design notes are in main checkout docs/design-references. No production exposure.
