import { useState } from 'react';
import { GameButton } from '@/components/game/GameUI';
import { deploymentCommand, type Deployment } from '@/lib/battle-preparation';
import { validStartingPlacement, type CombatAction } from '@/engine/core/persistent-combat';
import { validateAbilityScores } from '@/engine/core/ability-scores';
import { validateLevel } from '@/engine/core/progression';
import { rosterCombatant, type RosterEntry } from '@/engine/core/roster-prototype';
import { prototypeChoices } from '@/engine/core/prototype';
import type { EncounterState, PokemonCombatant } from '@/engine/core/types';
import type { GameDataRegistry } from '@/engine/data';
import PreparationMap from './PreparationMap';

export default function SoloPreparation({ state, registry, roster, canManage, canEditMap, busy, send }: {
  state: EncounterState;
  registry: GameDataRegistry;
  roster: RosterEntry[];
  canManage: boolean;
  canEditMap: boolean;
  busy: boolean;
  send: (command: CombatAction) => Promise<boolean>;
}) {
  const [chosenId, setChosenId] = useState('');
  const [chosenSpecies, setChosenSpecies] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const pokemon = state.combatants.filter((actor): actor is PokemonCombatant => actor.kind === 'pokemon');
  const allies = pokemon.filter(actor => actor.sideId === 'side-0');
  const opponents = pokemon.filter(actor => actor.sideId === 'side-1');
  const available = roster.filter(row => {
    if (pokemon.some(actor => actor.id === row.id) || state.combatants.some(actor => actor.id === `trainer-${row.trainerId}` && actor.sideId !== 'side-0')) return false;
    try {
      const actor = rosterCombatant(row, registry, 'side-0', 0);
      validateAbilityScores(actor.abilityScores);
      validateLevel(actor.level);
      return [actor.armorClass, actor.maximumHP, actor.currentHP].every(value => Number.isSafeInteger(value) && value > 0)
        && actor.currentHP <= actor.maximumHP;
    }
    catch { return false; }
  });
  const canActivate = (trainerId?: string) => allies.filter(actor => actor.trainerId === trainerId && actor.deployment === 'active').length < state.rules.activePokemonLimit;
  const selected = available.find(row => row.id === chosenId) ?? available.find(row => canActivate(`trainer-${row.trainerId}`)) ?? available[0];
  const species = prototypeChoices(registry);
  const opponent = species.find(choice => choice.id === chosenSpecies) ?? species[0];
  const startBlocker = !canManage ? 'Only an authorized campaign manager can start this battle.'
    : !allies.some(actor => actor.currentHP > 0 && actor.deployment === 'active') ? 'Add an active allied Pokémon.'
    : !opponents.some(actor => actor.currentHP > 0 && actor.deployment === 'active') ? 'Add an opponent.'
    : !validStartingPlacement(state) ? 'Fix occupied or blocked starting positions.' : '';

  async function save(command: CombatAction) {
    setSavedMessage('');
    const accepted = await send(command);
    if (accepted && command.action !== 'start') setSavedMessage('Preparation saved.');
    return accepted;
  }

  function deploy(actor: PokemonCombatant, next: Deployment) {
    const command = deploymentCommand(actor.id, actor, next);
    if (command) void save(command);
  }

  return <section className="prep-page space-y-5" aria-label="Saved battle preparation">
    <header><h2>Prepare for battle</h2><p>Your team and battlefield changes are saved to this encounter.</p></header>
    <fieldset disabled={busy || !canManage} className="space-y-2">
      <legend>Allied team</legend>
      {!allies.length && !available.length && <p>No eligible campaign Pokémon are available. Open your campaign roster to check your team.</p>}
      {!!available.length && <>
        <label>Campaign Pokémon <select className="prep-roster-select" value={selected?.id ?? ''} onChange={event => setChosenId(event.target.value)}>
          {available.map(row => <option key={row.id} value={row.id}>{row.data.given_name || row.name} · {row.trainerName}</option>)}
        </select></label>
        <GameButton disabled={!selected || allies.length >= 6 || !canActivate(`trainer-${selected.trainerId}`)} onClick={() => {
          if (selected) void save({action:'register',side:0,selection:{kind:'roster',pokemonId:selected.id}});
        }}>Add active Pokémon</GameButton>
        <GameButton disabled={!selected || allies.length >= 6} onClick={() => {
          if (selected) void save({action:'register',side:0,selection:{kind:'roster',pokemonId:selected.id},reserve:true});
        }}>Add reserve</GameButton>
      </>}
      {!!allies.length && <ul>{allies.map(actor => <li key={actor.id}>
        {actor.name} · {actor.deployment === 'active' ? 'Active' : 'Reserve'}
        {actor.trainerId && <GameButton disabled={actor.deployment !== 'active' && !canActivate(actor.trainerId)} onClick={() => deploy(actor, actor.deployment === 'active' ? 'recalled' : 'active')}>{actor.deployment === 'active' ? 'Move to reserves' : 'Make active'}</GameButton>}
        <GameButton onClick={() => deploy(actor, 'none')} aria-label={`Remove ${actor.name}`}>Remove</GameButton>
      </li>)}</ul>}
    </fieldset>
    <fieldset disabled={busy || !canManage} className="space-y-2">
      <legend>Opponents</legend>
      <label>Opponent species <select value={opponent?.id ?? ''} onChange={event => setChosenSpecies(event.target.value)}>
        {species.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
      </select></label>
      <GameButton disabled={!opponent || opponents.length >= 6} onClick={() => {
        if (opponent) void save({action:'register',side:1,selection:{kind:'species',speciesId:opponent.id}});
      }}>Add opponent</GameButton>
      {!!opponents.length && <ul>{opponents.map(actor => <li key={actor.id}>{actor.name} <GameButton aria-label={`Remove ${actor.name}`} onClick={() => void save({action:'remove-setup',actorId:actor.id})}>Remove</GameButton></li>)}</ul>}
    </fieldset>
    <section aria-label="Battlefield"><h3>Battlefield</h3>
      <PreparationMap state={state} registry={registry} edit={canEditMap} busy={busy} send={save}/>
    </section>
    {startBlocker && <p>{startBlocker}</p>}
    <p role="status">{busy ? 'Saving preparation...' : savedMessage}</p>
    <GameButton disabled={busy || !!startBlocker} onClick={() => void save({action:'start'})}>Start battle</GameButton>
  </section>;
}
