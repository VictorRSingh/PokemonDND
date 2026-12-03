# DM World & Quest Studio — approved product direction

Owner request (2026-12-01): DMs must be able to create custom maps and quests, and place markers players can interact with to advance those quests. This is a first-class feature, not a post-launch add-on.

## Shared world contract
Versioned map definitions contain terrain, collision, spawn, NPC identity, stable marker keys and links to an adventure scene. The initial schema is src/lib/world-map.ts; Bellwater uses it in src/lib/bellwater-maps.ts. The current 28 x 18 prototype dimension is temporary. The same map contract should drive rendering, preview and authoritative validation. Doors connect subareas of the same story scene; travel markers link existing region connections; quest and encounter markers link authored scene choices. NPCs are Pokemon. Trainers remain roster/ownership containers, never world avatars.

## Planned DM workspace
1. Tile palette, layers, paint/fill/erase, collision overlay, spawn placement, undo/redo, configurable dimensions and reusable templates.
2. Drag/drop markers and NPCs, doors, dialogue, skill checks, quest choices, item/reward triggers, encounter zones and portals. Bind to existing GM Studio adventure definitions and world graph. Explicit conditions, hidden/revealed marker states and one-time/repeatable interactions.
3. Quest authoring: objectives and stages, dependencies, branching dialogue, skill checks, encounters, outcome handling, rewards and completion. Reuse existing DND rules; unresolved numeric rewards remain disabled until validated.
4. Playtest as player using separate fixtures, validate reachability, identifiers, target links, missing conditions and rewards; versioned export/import and draft/publish.
5. Campaign-specific authorization: only authorized owner/DM can edit and publish. Players can read only the published map and visible interactions appropriate to their campaign and progress. Keep private DM data off player responses. Preserve adventure revision, command idempotency, ownership, server-side validation, transactions, and deterministic rolls. Never execute arbitrary scripts supplied by map authors.
6. Pin each running adventure to its published map/quest revision; explicit safe migration to newer revision. Store map drafts separately from live play. Multiplayer must use authoritative positions and permissions before interactions can change persistent state.

Current implementation is a map/marker schema, validation, and authored Bellwater sample, not a functional visual DM editor. No new DB tables or APIs were introduced. A later implementation package will deliver the editor, persistence and publishing controls.
