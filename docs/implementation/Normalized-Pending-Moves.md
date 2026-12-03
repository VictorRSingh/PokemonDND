# Normalized pending move catalog

## Purpose and status

The catalog in [normalized-pending-moves.json](normalized-pending-moves.json) describes **all 179 moves pending at gameplay commit 554807c** (494/673 executable). It is a source-grounded implementation specification, not a runtime manifest. No move is registered, enabled, or marked individually verified by this catalog. The existing engine and original handbook source remain authoritative.

Every record contains the original source object, its audited SHA-256, the registry-normalized move metadata (typing, move power, PP, activation and concentration), a target specification, proposed implementation route, ordered structured effect steps, required capability IDs, review notes, and applicable acceptance checks. Ordinary four-band dice scaling is extracted from the original higher-level text; special scaling, choices and tables are described separately. A null value means unresolved, not zero or a default.

The routeDefinitions map points to existing code for reuse. The steps use descriptive operation IDs, not actual functions, and are not a new move interpreter or architecture. Required capabilities are a planning index, not a claim that every capability is absent. Inspect the current engine before adding one. Keep the existing MoveManager and implement only the missing behavior.

## Workflow for Codex

From the repository root:

    node scripts/inspect-normalized-pending-moves.cjs --summary
    node scripts/inspect-normalized-pending-moves.cjs --starter
    node scripts/inspect-normalized-pending-moves.cjs --move bide
    node scripts/inspect-normalized-pending-moves.cjs --capability charge-release
    node scripts/inspect-normalized-pending-moves.cjs --route reaction

The script validates coverage, source hashes, original source objects, registry metadata, current audit/MoveManager consistency, ordinary dice scaling, capability index and record shape. It returns only the requested records, so there is no need to load the entire large catalog into the model context. It also filters family and capability queries to moves still pending in the current audit. It is read-only; run again after implementing a batch. The source snapshot is intentionally preserved; implemented entries are not removed from it.

Use starter priority and capabilityIndex to choose groups. Read each selected record's reviewNotes and raw handbook text before implementing. Some rows contain contradictions or missing details; resolve from the original handbook, record a documented ruling where appropriate, or defer the move and implement another. Do not translate prose conflicts into fabricated runtime defaults. In particular, the existing Curse reconciliation is identified explicitly, and the source errors for Nightmare, Lunge, Roar of Time, Spacial Rend, Signal Beam and other entries are retained.

For each move, implement through the existing direct, area, support, reaction or turn/scheduler paths. Map explicit fields into existing reviewed manifests where supported; add focused mechanics only where required. Do not copy these specification records into reviewed-direct-moves.json or reviewed-area-moves.json verbatim. Use the standard sandbox, deterministic replay and existing regression gates in Move-Automation-Handoff.md. Update the live coverage audit, verified ledger only after actual handbook verification, and backlog. Do not change source metadata or source hashes simply to pass validation.

All structured drafts still require semantic review and implementation tests. A passing catalog validator proves data integrity and coverage, not complete handbook fidelity or runtime support. No changes to engine behavior, production, or the database are necessary for normalization.
