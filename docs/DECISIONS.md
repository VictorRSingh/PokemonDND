# Architectural decisions

These decisions apply to the local application. Implementation evidence is linked through [Architecture](ARCHITECTURE.md) and [Project state](PROJECT_STATE.md).

| Decision | Verified implementation | Open design or delivery question |
| --- | --- | --- |
| Independent personal and campaign records | A campaign import copies the trainer and Pokémon into campaign tables. Campaign membership changes leave personal ownership intact. | Define what happens to the campaign copy on rejoin, re-import or ownership transfer. |
| Campaign progression stays isolated | Encounter combat changes the encounter snapshot. Completion records history. Campaign data has no automatic export to personal records. | Define persistent campaign HP, XP, PP and inventory, recovery rules, and exactly-once rewards. |
| Human, assisted and automated DMs | Campaign settings represent all three modes. Human and assisted modes recognize DM members. Automated mode disables human DM roles and can run enemy AI. Mode changes enforce membership and owner constraints. | Define how assistance differs from human play and how changing mode interacts with an active encounter. |
| DM can also play | Independent DM and player flags allow both roles. Owner can opt into trainer participation and must play in automated campaigns. | Specify when a dual-role person is acting as a player versus adjudicating. |
| Membership and late joining | Invitations, active membership, capacity, leave/remove/restore and late-join settings exist. Join and restore check the campaign start timestamp. | Select the event that sets the campaign start timestamp. Define roster and active encounter behavior for late arrivals and returning members. |
| Individual combatant initiative | New multiplayer encounters enforce individual initiative. Local sandbox also exposes group initiative. | Verify trainer timing and how switching affects initiative under tabletop rules. |
| Persistent encounters | Server snapshots, version checks, transactional events and completion history support recovery. | Define event retention, snapshot compatibility and in-progress prompt recovery. |
| Configurable Pokémon control | Multiplayer binds roster combatants to membership. Human/assisted managers can control enemies and explicitly override allied ownership. | Define delegation, disconnect and role-change recovery, and additional control modes. |
| Server-side authorization | Session identity, active membership, role and record ownership are checked server-side. The combat core validates turn and action eligibility. | Agree on visibility of roster/combat details and verify the access matrix end to end. |
| Campaign difficulty and encounter override | AI reads campaign difficulty as a fallback and honors an explicit encounter setting. Custom campaign difficulty maps to normal in the current service. | Decide custom difficulty semantics and which other settings should update during an encounter. |
| Multiplayer readiness and ownership | Readiness is stored by member, allied selection is scoped to the player, edits reset readiness and a manager starts after registered trainers are ready. | Define membership reconciliation and handoff when the roster changes or a client disconnects. |

The roster policy currently exposes DM approval in human/assisted settings while the import service permits only unrestricted imports. Approval criteria, requester/reviewer actions and audit history remain open.
