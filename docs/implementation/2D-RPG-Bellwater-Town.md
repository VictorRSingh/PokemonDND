# Bellwater town package 2.3–2.6 — desktop checkpoint

Approved smooth movement remains intact. Branch feat/2d-rpg-overhaul, desktop worktree only. No commit, push, deployment, migration, or campaign record mutation.

Implemented: versioned map/marker schema, five map areas (Reed Landing, Glass Causeway, Lantern Tower, healing centre, market), original expanded terrain and interior tile rendering, doors/return points, animated Pokemon NPCs and dialogue, read-only campaign party selection (one to six, leader first, fainted Pokemon excluded). Existing RF4 travelling slots are respected when policy is active; legacy campaigns use their own collection. No trainer avatar. NPC service dialogues and market display are intentionally non-mutating; no healing, purchases, inventory, actual encounter creation or saved quest progress yet.

Assets: original placeholder tile art; new pinned local SpriteCollab idle sheets for Psyduck, Chansey and Kecleon alongside party samples. Keep asset source and attribution outside the application repo for private evaluation. Other selected species use existing PokeAPI static fallback until their directional sheets are imported. PMDM license clarification and final art pack remain outstanding.

Existing database check: 45 campaign Pokemon rows, no progression-enabled campaigns; RF4 migration tables are not applied on this local database. No migration necessary for the read-only legacy roster picker. Do not mutate the shared database; use a separate test database before persistent RF4 integration.

Manual acceptance: reload /campaigns/world-preview; interact with ferrymaster; dismiss dialogue; visit red-roof healing centre (door 12,7), talk to Chansey, return; visit blue-roof market (door 21,7), talk to Kecleon, browse display and return. Choose campaign party on Party panel; select active campaign, one or more healthy Pokemon, leader, explore. Check saved HP and names match existing collection, movement stays smooth, no changes in campaign records. Existing story route still works. NPC dialogues are preview only.

DM authoring direction documented in 2D-RPG-DM-World-Quest-Studio.md. Full visual editor, published maps, authoritative recovery/economy and combat are future milestones.
