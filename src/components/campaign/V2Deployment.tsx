import { useState } from 'react';
import { GameButton } from '@/components/game/GameUI';
import { authorizeV2, type SavedCombatCommand } from '@/engine/core/v2/access';
import { activeCapacity, legalPlacement, replacementPositions } from '@/engine/core/v2/placement';
import { reservesFor } from '@/engine/core/v2/turns';
import { statusRestrictions } from '@/engine/core/status-rules';
import type { Lobby, Principal } from '@/engine/core/multiplayer';
import type { Position } from '@/engine/core/types';
import type { PublicV2Encounter, V2Pokemon } from '@/engine/core/v2/types';

type Props = {
  model: PublicV2Encounter; lobby: Lobby | null; principal: Principal;
  busy: boolean; send: (command: SavedCombatCommand) => Promise<boolean>;
};
const cellName = (cell: Position) => cell.x + ', ' + cell.y + ' ft';

export function pokemonOwner(model: PublicV2Encounter, id: string) {
  const actor = model.combatants.find(candidate => candidate.id === id);
  return actor?.sideId === 'side-1' ? 'Opponent' : model.teams.find(team => team.id === actor?.teamId)?.trainerName;
}

export function V2PendingReplacements(props: Props) {
  const { model } = props;
  if (!model.pendingReplacements.length) return null;
  return <section className="rounded-lg border border-yellow-400/50 bg-slate-900 p-3" aria-label="Pending replacements">
    <h2>Pending replacements</h2>
    {!model.turn && <p role="status">Battle is waiting for a replacement decision.</p>}
    {model.pendingReplacements.map(id => {
      const outgoing = model.combatants.find(actor => actor.id === id);
      return outgoing && <Replacement key={id} {...props} outgoing={outgoing}/>;
    })}
  </section>;
}

export function V2PendingMoveSwitches(props: Props) {
  const {model,busy,send,lobby,principal}=props;
  const requests=model.pendingMoveSwitches??[];
  if(!requests.length)return null;
  return <section className="rounded-lg border border-sky-400/50 bg-slate-900 p-3 space-y-2" aria-label="Move replacement choices">
    <h2>Choose a replacement</h2>
    {requests.map((request,index)=>{
      const outgoing=model.combatants.find(actor=>actor.id===request.targetId);
      if(!outgoing)return null;
      const reserves=reservesFor(model,outgoing).filter(actor=>activeCapacity(model,actor,outgoing.id)&&!!outgoing.position&&legalPlacement(model,outgoing.position,outgoing.id));
      const first=index===0,permitted=!authorizeV2(model,lobby,principal,{action:'resolve-move-switch',outgoingId:outgoing.id});
      return <fieldset key={outgoing.id} disabled={busy||!first} className="space-y-2">
        <legend>{outgoing.name} · {request.kind==='forced'?'forced switch':request.kind==='baton'?'Baton Pass':'move switch'}</legend>
        {permitted?<>
          {reserves.map(reserve=><GameButton key={reserve.id} onClick={()=>void send({action:'resolve-move-switch',outgoingId:outgoing.id,incomingId:reserve.id})}>{reserve.name} · {reserve.currentHP}/{reserve.maximumHP} HP</GameButton>)}
          <GameButton variant="secondary" onClick={()=>void send({action:'resolve-move-switch',outgoingId:outgoing.id})}>Stay</GameButton>
        </>:<p>Waiting for {pokemonOwner(model,outgoing.id)} or an authorized DM.</p>}
      </fieldset>;
    })}
  </section>;
}

function Replacement({ model, lobby, principal, busy, send, outgoing }: Props & { outgoing: V2Pokemon }) {
  const [reserveId, setReserveId] = useState('');
  const [tile, setTile] = useState('');
  const reserves = reservesFor(model, outgoing);
  const incoming = reserves.find(actor => actor.id === reserveId) ?? reserves[0];
  const positions = incoming ? replacementPositions(model, outgoing, incoming) : [];
  const position = positions.find(cell => cellName(cell) === tile) ?? (positions.length === 1 ? positions[0] : undefined);
  const decline = { action:'decline-replacement', outgoingId:outgoing.id } as const;
  const permitted = !authorizeV2(model, lobby, principal, decline);
  return <fieldset disabled={busy} className="space-y-2">
    <legend>{outgoing.name} fainted · {pokemonOwner(model, outgoing.id)}</legend>
    {!positions.length && <p role="status">No legal tile is available. The replacement stays pending.</p>}
    {permitted ? <>
      <label>Replacement Pokémon <select aria-label={'Replacement for ' + outgoing.name} value={incoming?.id ?? ''} onChange={event => setReserveId(event.target.value)}>
        {reserves.map(actor => <option key={actor.id} value={actor.id}>{actor.name} · {actor.currentHP} HP</option>)}
      </select></label>
      {!!positions.length && <label> Replacement tile <select value={position ? cellName(position) : ''} onChange={event => setTile(event.target.value)}>
        <option value="">Select a tile</option>
        {positions.map(cell => <option key={cellName(cell)}>{cellName(cell)}</option>)}
      </select></label>}
      <GameButton disabled={!incoming || !position} onClick={() => {
        if (incoming && position) void send({ action:'replace-fainted', outgoingId:outgoing.id, incomingId:incoming.id, position });
      }}>Replace for free</GameButton>
      <GameButton variant="secondary" onClick={() => { if (confirm('Decline this free replacement?')) void send(decline); }}>Decline replacement</GameButton>
    </> : <p>Waiting for {pokemonOwner(model, outgoing.id)} or an authorized DM.</p>}
  </fieldset>;
}

export function V2ReserveActions({ model, lobby, principal, busy, send, actorId }: Props & { actorId: string }) {
  const [tile, setTile] = useState('');
  const actor = model.combatants.find(candidate => candidate.id === actorId);
  if (!actor) return null;
  const reserves = reservesFor(model, actor);
  const spawn = (model.policies.spawnCells[actor.sideId] ?? []).filter(cell => legalPlacement(model, cell));
  const position = spawn.find(cell => cellName(cell) === tile) ?? spawn[0];
  const actionUnavailable = busy ? 'Resolve the pending action first'
    : model.initiative[model.turn?.slotIndex ?? -1]?.id !== actorId ? 'Waiting for this Pokémon’s turn'
    : actor.actionForfeited || statusRestrictions(actor).incapacitated ? 'Action unavailable'
    : !model.turn?.resources.actionAvailable ? 'Action spent' : undefined;
  return <section className="space-y-2" aria-label="Switch and deploy">
    <p>Switching spends this Pokémon’s action and ends its turn. Entering Pokémon wait until round {model.round + 1} to take a turn or react.</p>
    <p>{model.policies.allowAdditionalDeployment ? 'Additional deployment spends one action and requires a free spawn tile.' : 'Additional deployment is disabled.'} Bag unavailable.</p>
    {model.policies.allowAdditionalDeployment && (spawn.length ? <label>Deployment tile <select value={position ? cellName(position) : ''} onChange={event => setTile(event.target.value)}>
      {spawn.map(cell => <option key={cellName(cell)}>{cellName(cell)}</option>)}
    </select></label> : <p>No legal spawn tile is available.</p>)}
    {!reserves.length && <p>No healthy reserves are available on this team.</p>}
    <ul>{reserves.map(reserve => {
      const swap = { action:'switch', actorId, incomingId:reserve.id } as const;
      const reason = actionUnavailable ?? authorizeV2(model, lobby, principal, swap)
        ?? (!actor.position || !legalPlacement(model, actor.position, actor.id) || !activeCapacity(model, reserve, actor.id) ? 'Outgoing tile or deployment limit blocks this switch' : undefined);
      const deploy = position && { action:'deploy', actorId, incomingId:reserve.id, position } as const;
      const deployReason = actionUnavailable ?? authorizeV2(model, lobby, principal, swap)
        ?? (!position ? 'No free spawn tile' : !activeCapacity(model, reserve) ? 'Deployment limit reached' : undefined);
      return <li key={reserve.id} className="space-y-1">
        <strong>{reserve.name} · {reserve.currentHP}/{reserve.maximumHP} HP</strong>
        <div className="flex flex-wrap gap-2">
          <GameButton disabled={!!reason} title={reason} onClick={() => void send(swap)}>Switch to {reserve.name}</GameButton>
          {model.policies.allowAdditionalDeployment && <GameButton disabled={!!deployReason} title={deployReason} onClick={() => { if (deploy) void send(deploy); }}>Deploy {reserve.name}</GameButton>}
        </div>
        {(reason || model.policies.allowAdditionalDeployment && deployReason) && <small>{[...new Set([reason, model.policies.allowAdditionalDeployment ? deployReason : undefined].filter(Boolean))].join(' · ')}</small>}
      </li>;
    })}</ul>
  </section>;
}
