# PokémonDND v2.0 gameplay specification

Approved source: [audit handoff](../history/PokemonDND-V2-Codex-Audit-Handoff.md).

## Confirmed gameplay requirements (46)

### Combat
- G01 Pokémon-only tactical combat; trainers have no battlefield tokens, initiative or direct combat turns.
- G02 Multiple active Pokémon per trainer.
- G03 No universal fixed active limit; bounded by available travelling team and applicable encounter rules.
- G04 Tactical grid-based combat.
- G05 Individual Pokémon initiative.
- G06 Voluntary switching consumes outgoing Pokémon's action.
- G07 Hybrid manual and automatic dice rolls.
- G08 Combat bag access configurable per encounter.
- G09 Additional deployment during combat configurable per encounter.
- G10 Free replacement of fainted Pokémon from reserves.
- G11 Newly deployed Pokémon roll individual initiative; first turn no earlier than next round.
- G12 Preserve existing D&D-style action, bonus action, movement and reaction economy.
- G13 Preserve existing move resource rules; audit their actual semantics.

### Trainers and progression
- G14 Trainers own Pokémon, roleplay and perform out-of-combat skill checks.
- G15 Maximum six Pokémon per travelling team.
- G16 Independent campaign copies of imported Pokémon.
- G17 Capture during or outside combat.
- G18 Participants receive full XP; reserves receive reduced XP.
- G19 Automatic leveling, player-confirmed evolution.
- G20 Trainer levels, skills and proficiency progression.
- G21 Reserve XP multiplier configurable per campaign, default 50%.
- G22 Trainer XP from adventure objectives, skill challenges and story milestones.
- G23 Retain existing D&D-style trainer attributes and adapt skills.

### Campaign and exploration
- G24 Story, exploration and battles.
- G25 Structured and open-ended campaigns.
- G26 Interactive world map and narrative scenes.
- G27 Prebuilt and custom regions.
- G28 Random and player-initiated encounters.
- G29 Time and weather configurable per campaign.
- G30 Party travels together; independent local actions allowed.
- G31 Import existing trainers/Pokémon or create new ones, configurable by owner.
- G32 Classic, Tabletop RPG, Hardcore and Custom campaign presets.
- G33 Selectable actions plus custom free-text actions.
- G34 Automatic saves plus DM-created checkpoints.

### Multiplayer and DM
- G35 Rule-based automated DM; optional AI storytelling, no mandatory LLM.
- G36 Configurable multiplayer story decision policies.
- G37 Configurable disconnected-player behavior.
- G38 Human/automated DM switching at safe transition points.
- G39 Configurable late joining.
- G40 Configurable voting ties and timeouts.
- G41 Optional consensual PvP.

### Economy and consequences
- G42 Individual inventories plus shared party storage with configurable shared storage access permissions.
- G43 Trading configurable per campaign.
- G44 Healing and recovery configurable per campaign.
- G45 Optional permanent Pokémon death campaign rule.
- G46 Configurable battle defeat consequences.

## Target experience and proposed architecture constraints
Campaign → optional chapter → adventure → scene → encounter → optional battle → outcome. Locations and world state persist across scenes. An encounter need not become combat. Continue Adventure resolves authoritative state and routes to the correct screen, including preparation, readiness, combat, results and exploration. Player navigation: Adventure (map and scenes), Party (trainer and members), Pokémon (team and storage), Bag (inventory and trading), Journal (history and objectives). Separate role-restricted DM Studio and settings. Keep sandbox outside campaigns. Prefill teams and automate encounter configuration where appropriate; ordinary players should never manipulate snapshot versions or server synchronization. Preserve navy/gold identity as a proposed visual direction, not a final UI specification.

Use shared single/multiplayer services, server-authoritative validated commands, ownership and turn authorization, atomic inventory/trade/reward transactions, idempotency, reconnect recovery and historical compatibility. AI may suggest narrative or commands but cannot directly mutate authoritative state. Unsupported free-text actions without AI require explicit handling. Core invariants cannot be bypassed by policies or DM rulings. Presets populate defaults; exact preset values remain open. Do not assume new infrastructure or rewrite the stack without evidence.
