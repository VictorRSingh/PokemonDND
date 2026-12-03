import { useState } from 'react';
import { GameButton, PokemonSprite } from '@/components/game/GameUI';
import { mapAxis } from '@/lib/battle-preparation';
import { authorizeV2, type SavedCombatCommand } from '@/engine/core/v2/access';
import { activeCapacity, deployed, legalPlacement, samePosition, setupPosition } from '@/engine/core/v2/placement';
import { v2Readiness } from '@/engine/core/v2/views';
import type { PublicV2Encounter, V2Pokemon } from '@/engine/core/v2/types';
import type { Lobby, Principal } from '@/engine/core/multiplayer';
import type { RosterEntry } from '@/engine/core/roster-prototype';
import type { EncounterState, Position } from '@/engine/core/types';
import { prototypeChoices } from '@/engine/core/prototype';
import type { GameDataRegistry } from '@/engine/data';
import PreparationMap from './PreparationMap';

const cells = mapAxis.flatMap(x => mapAxis.map(y => ({ x, y, elevation: 0 })));
const key = (cell: Position) => [cell.x, cell.y, cell.elevation].join(', ');

export default function V2Preparation({ model, view, lobby, principal, registry, roster, busy, send, automaticSetup=false, embedded=false }: {
  model: PublicV2Encounter; view: EncounterState; lobby: Lobby | null; principal: Principal;
  registry: GameDataRegistry; roster: RosterEntry[]; busy: boolean;
  send: (command: SavedCombatCommand) => Promise<boolean>;
  automaticSetup?:boolean;
  embedded?:boolean;
}) {
  const configure=principal.manager&&!automaticSetup;
  const [chosenId, setChosenId] = useState('');
  const [speciesId, setSpeciesId] = useState('');
  const [chosenSpawn, setChosenSpawn] = useState('');
  const available = roster.filter(row => !model.combatants.some(actor => actor.id === row.id));
  const selected = available.find(row => row.id === chosenId) ?? available[0];
  const choices = prototypeChoices(registry);
  const species = choices.find(choice => choice.id === speciesId) ?? choices[0];
  const readiness = v2Readiness(model, lobby?.ready ?? {});
  const mine = readiness.teams.find(team => team.memberId === principal.memberId);
  const opponents = model.combatants.filter(actor => actor.sideId === 'side-1');
  const allyCells = model.policies.spawnCells['side-0'] ?? [];
  const spawnChoices = cells.filter(cell => !allyCells.some(placed => samePosition(placed, cell)));
  const spawn = spawnChoices.find(cell => key(cell) === chosenSpawn) ?? spawnChoices[0];
  const start = { action: 'start' } as const;
  const startBlocker = authorizeV2(model, lobby, principal, start)
    ?? (model.combatants.some(actor => deployed(actor) && !legalPlacement(model, actor.position!, actor.id)) ? 'Fix blocked starting positions before launch' : undefined);
  const hasCell = Boolean(setupPosition(model, 'side-0'));
  const selectedTeamAtLimit = !!mine && (mine.selected >= 6 || mine.active >= (model.policies.activeLimitPerTeam ?? Infinity));
  const allyLimitReached = readiness.teams.reduce((total, team) => total + team.active, 0) >= (model.policies.activeLimitPerSide ?? Infinity);

  function changeSpawn(next: readonly Position[]) {
    void send({ action:'encounter-policy', policies:{ spawnCells:{ ...model.policies.spawnCells, 'side-0':next } } });
  }

  function actorRow(actor: V2Pokemon) {
    const remove = { action: 'remove-setup', actorId: actor.id } as const;
    const change = { action: 'deploy-setup', actorId: actor.id, reserve: actor.deployment === 'active' } as const;
    const own = (!automaticSetup||Boolean(actor.teamId))&&!authorizeV2(model, lobby, principal, remove);
    const positions = !automaticSetup && own && deployed(actor) ? cells.filter(cell => legalPlacement(model, cell, actor.id)) : [];
    const current = actor.position && key(actor.position);
    return <li key={actor.id} className="flex flex-wrap items-center gap-2">
      <span>{actor.name} · {deployed(actor) ? 'Active' : 'Reserve'}</span>
      {own && <>
        {actor.teamId && <GameButton disabled={!change.reserve && (!hasCell || !activeCapacity(model, actor))} onClick={() => void send(change)}>{change.reserve ? 'Move to reserves' : 'Make active'}</GameButton>}
        <GameButton aria-label={'Remove ' + actor.name} onClick={() => void send(remove)}>Remove</GameButton>
        {!!positions.length && <label>Starting tile <select aria-label={'Starting tile for ' + actor.name} value={current} onChange={event => {
          const position = positions.find(cell => key(cell) === event.target.value);
          if (position) void send({ action:'place', actorId:actor.id, position });
        }}>{positions.map(cell => <option key={key(cell)}>{key(cell)}</option>)}</select></label>}
      </>}
    </li>;
  }

  if(embedded&&automaticSetup)return <section className="world-battle-prep" aria-label="Pokemon-only battle preparation">
    <div className="world-prep-heading"><h3>Prepare for battle</h3><p>Choose which travelling Pokemon will enter combat.</p></div>
    <div className="world-prep-columns">
      <fieldset disabled={busy} className="world-prep-side">
        <legend>Your party</legend>
        {readiness.teams.map(team=><div key={team.teamId} className="world-prep-team"><strong>{team.trainerName} <small>{team.active} active / {team.selected} selected</small></strong><ul>{model.combatants.filter(a=>a.teamId===team.teamId).map(actorRow)}</ul></div>)}
        {selected&&principal.player?<><label className="world-prep-selector">Choose Pokemon<select aria-label="Campaign Pokemon" value={selected.id} onChange={e=>setChosenId(e.target.value)}>{available.map(row=><option key={row.id} value={row.id}>{row.data.given_name||row.name}</option>)}</select></label>
          <div className="world-prep-card" data-side="ally"><PokemonSprite number={selected.number} name={selected.name}/><div><strong>{selected.data.given_name||selected.name}</strong><small>Lv. {selected.data.current_level??selected.data.level} · {selected.data.current_hit_points??selected.data.hit_points}/{selected.data.hit_points} HP</small></div></div>
          <div className="world-prep-actions"><GameButton disabled={!hasCell||selectedTeamAtLimit||allyLimitReached} onClick={()=>void send({action:'register',side:0,selection:{kind:'roster',pokemonId:selected.id}})}>Add active Pokemon</GameButton><GameButton disabled={(mine?.selected??0)>=6} onClick={()=>void send({action:'register',side:0,selection:{kind:'roster',pokemonId:selected.id},reserve:true})}>Add reserve</GameButton></div>
        </>:<p>No more travelling Pokemon to add.</p>}
      </fieldset>
      <section className="world-prep-side"><h4>Opponents</h4>{opponents.map(a=><div className="world-prep-card" data-side="enemy" key={a.id}>{registry.getSpecies(a.pokemon.speciesId)&&<PokemonSprite number={registry.getSpecies(a.pokemon.speciesId)!.number} name={a.name}/>}<div><strong>{a.name}</strong><small>Lv. {a.level} · {deployed(a)?'Active':'Reserve'}</small></div></div>)}
        <details className="world-prep-map"><summary>Preview battlefield</summary><PreparationMap state={view} registry={registry} edit={false} busy={busy}/></details>
      </section>
    </div>
    <footer className="world-prep-launch">{startBlocker&&<p role="status">{startBlocker}</p>}<GameButton disabled={busy||!!startBlocker} onClick={()=>void send(start)}>Begin Battle</GameButton></footer>
  </section>;
  return <section className="prep-page space-y-5" aria-label="Pokémon-only battle preparation">
    <header><h2>Prepare for battle</h2><p>Pokémon-only combat · Each deployed Pokémon rolls its own initiative.</p></header>
    <fieldset className="space-y-3" disabled={busy}>
      <legend>Travelling teams</legend>
      {readiness.teams.map(team => <section key={team.teamId} className="rounded border border-slate-700 p-3">
        <h3>{team.trainerName}{team.memberId === principal.memberId ? ' · Your team' : ''}</h3>
        <p>{team.selected}/6 selected · {team.active} active{lobby ? team.ready ? ' · Ready' : ' · Preparing' : ''}</p>
        <ul>{model.combatants.filter(actor => actor.teamId === team.teamId).map(actorRow)}</ul>
      </section>)}
      {principal.player && <>
        {selected ? <label>Campaign Pokémon <select className="prep-roster-select" value={selected.id} onChange={event => setChosenId(event.target.value)}>
          {available.map(row => <option key={row.id} value={row.id}>{row.data.given_name || row.name} · {row.trainerName}</option>)}
        </select></label> : <p>No further campaign Pokémon are available to select.</p>}
        <div className="flex flex-wrap gap-2">
          <GameButton disabled={!selected || !hasCell || selectedTeamAtLimit || allyLimitReached} onClick={() => {
            if (selected) void send({ action:'register', side:0, selection:{ kind:'roster', pokemonId:selected.id } });
          }}>Add active Pokémon</GameButton>
          <GameButton disabled={!selected || (mine?.selected ?? 0) >= 6} onClick={() => {
            if (selected) void send({ action:'register', side:0, selection:{ kind:'roster', pokemonId:selected.id }, reserve:true });
          }}>Add reserve</GameButton>
          {lobby && <GameButton disabled={!mine?.active} onClick={() => void send({ action:'ready', ready:!mine?.ready })}>{mine?.ready ? 'Unready' : 'Ready up'}</GameButton>}
        </div>
        {selected && (!hasCell || selectedTeamAtLimit || allyLimitReached) && <p>Active selection requires a free tile and room under the team and encounter limits.</p>}
      </>}
    </fieldset>
    <fieldset className="space-y-3" disabled={busy}>
      <legend>Opponents</legend>
      {configure && <><label>Opponent species <select value={species?.id ?? ''} onChange={event => setSpeciesId(event.target.value)}>
        {choices.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
      </select></label> <GameButton disabled={!species || !setupPosition(model, 'side-1') || opponents.filter(deployed).length >= (model.policies.activeLimitPerSide ?? Infinity)} onClick={() => {
        if (species) void send({ action:'register', side:1, selection:{ kind:'species', speciesId:species.id } });
      }}>Add opponent</GameButton></>}
      <ul>{opponents.map(actorRow)}</ul>
    </fieldset>
    {!automaticSetup&&<fieldset className="space-y-2" disabled={busy}>
      <legend>Encounter policies</legend>
      <p>Bag unavailable until campaign inventory support is available.</p>
      {principal.manager ? <label><input type="checkbox" checked={model.policies.allowAdditionalDeployment} onChange={event => void send({
        action:'encounter-policy', policies:{ allowAdditionalDeployment:event.target.checked },
      })}/> Allow additional deployment</label> : <p>Additional deployment {model.policies.allowAdditionalDeployment ? 'enabled' : 'disabled'}.</p>}
      {model.policies.allowAdditionalDeployment && principal.manager && <>
        <p>Additional deployment spends the active Pokémon’s action and requires a configured spawn tile.</p>
        <label>Ally spawn tile <select value={spawn ? key(spawn) : ''} onChange={event => setChosenSpawn(event.target.value)}>
          {spawnChoices.map(cell => <option key={key(cell)}>{key(cell)}</option>)}
        </select></label> <GameButton disabled={!spawn} onClick={() => { if (spawn) changeSpawn([...allyCells, spawn]); }}>Add spawn tile</GameButton>
        <ul>{allyCells.map(cell => <li key={key(cell)}>{key(cell)} <GameButton aria-label={'Remove spawn tile ' + key(cell)} onClick={() => changeSpawn(allyCells.filter(item => !samePosition(item, cell)))}>Remove</GameButton></li>)}</ul>
      </>}
    </fieldset>}
    <section aria-label="Battlefield"><h3>Battlefield</h3>
      <PreparationMap state={view} registry={registry} edit={configure} busy={busy} send={send}/>
    </section>
    {startBlocker && <p role="status">{startBlocker}</p>}
    <GameButton disabled={busy || !!startBlocker} onClick={() => void send(start)}>{automaticSetup?'Begin Battle':'Start battle'}</GameButton>
  </section>;
}
