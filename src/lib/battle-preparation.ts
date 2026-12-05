import { eligiblePokemonSides } from '@/engine/core/encounter';
import { validStartingPlacement } from '@/engine/core/persistent-combat';
﻿import { multiplayerStartChecks, registeredTrainersEligible, type Lobby, type Principal } from '@/engine/core/multiplayer';
import type { EncounterState, PokemonCombatant } from '@/engine/core/types';

export type Deployment = 'active' | 'recalled' | 'none';
export const mapAxis = Array.from({ length: 15 }, (_, index) => -30 + index * 5);

export function registeredOwners(lobby: Lobby) {
  return [...new Set(Object.values(lobby.owners))];
}

type Requirement = { id:'team'|'trainers'|'readiness'|'opponent'|'placement'; text:string; status:'ready'|'blocked'|'waiting' };
export function startRequirements(state:EncounterState,lobby:Lobby,principal:Principal,eligibleMembers?:ReadonlySet<string>):Requirement[]{
 const checks=multiplayerStartChecks(state,lobby);
 const sides=eligiblePokemonSides(state);
 const team=checks.ownedActive&&sides.has('side-0');
 const opponent=sides.has('side-1');
 const readiness=checks.ready===checks.total;
 const eligible=!eligibleMembers||registeredTrainersEligible(lobby,eligibleMembers);
 const registered=new Set(Object.values(lobby.owners));
 const participantGate=eligibleMembers!==undefined&&eligibleMembers.size>=2&&[...eligibleMembers].every(member=>registered.has(member));
 const placement=validStartingPlacement(state);
 const ownsActive=state.combatants.some(actor=>actor.kind==='pokemon'&&actor.sideId==='side-0'&&actor.deployment==='active'&&actor.currentHP>0&&lobby.owners[actor.id]===principal.memberId);
 const ownBlock=!ownsActive&&principal.player;
 const rows:Requirement[]=[
  {id:'team',text:team?'Active allied Pokémon selected':ownBlock?'Select at least one active allied Pokémon.':'Waiting for an active allied Pokémon.',status:team?'ready':ownBlock?'blocked':'waiting'},
  {id:'opponent',text:opponent?'Opponent prepared':principal.manager?'Add an opponent before starting.':'Waiting for the GM to add an opponent.',status:opponent?'ready':principal.manager?'blocked':'waiting'},
  ...(state.rules.battlefield==='grid'||!placement?[{id:'placement',text:placement?'Starting positions valid':principal.manager?'Fix occupied or blocked starting positions.':'Waiting for the GM to fix starting positions.',status:placement?'ready':principal.manager?'blocked':'waiting'} as const]:[]),
 ];
 if(!eligible)rows.push({id:'trainers',text:'A registered trainer is no longer eligible for this battle.',status:principal.manager?'blocked':'waiting'});
 if(eligibleMembers!==undefined&&(eligibleMembers.size<2||!participantGate))rows.push({id:'trainers',text:eligibleMembers.size<2?'At least two active player trainers are required.':'Every active player must register a trainer before launch.',status:principal.manager?'blocked':'waiting'});
 // With no team registered, the team row is the actionable prerequisite.
 if(team&&checks.total>0){
  const ownUnready=principal.player&&registeredOwners(lobby).includes(principal.memberId)&&lobby.ready[principal.memberId]!==true;
  const instruction=ownUnready?(ownsActive?'. Ready up when your team is set.':'. Select an active Pokémon to ready up.'):'';
  rows.push({id:'readiness',text:checks.ready+' of '+checks.total+' registered trainers ready'+instruction,status:readiness?'ready':ownUnready?'blocked':'waiting'});
 }
 return rows;
}
export function startBlocker(state:EncounterState,lobby:Lobby,principal:Principal,eligibleMembers?:ReadonlySet<string>){
 if(state.status!=='setup')return 'This encounter is no longer in preparation.';
 if(!principal.manager)return 'DM permission required';
 const rows=startRequirements(state,lobby,principal,eligibleMembers);
 for(const id of ['trainers','readiness','team','placement','opponent']){
  const row=rows.find(row=>row.id===id&&row.status!=='ready');
  if(row)return id==='readiness'?'All registered trainers must be ready':id==='team'?'Select at least one active allied Pokémon.':row.text;
 }
}

export function deploymentCommand(id: string, previous: PokemonCombatant | undefined, next: Deployment) {
  if ((previous?.deployment ?? 'none') === next) return;
  if (next === 'none') return { action: 'remove-setup', actorId: id } as const;
  if (previous) return { action: 'deploy-setup', actorId: id, reserve: next === 'recalled' } as const;
  return { action: 'register', side: 0, selection: { kind: 'roster', pokemonId: id }, reserve: next === 'recalled' } as const;
}

export function isNewerEncounterSnapshot(value: unknown, id: string, currentVersion: number) {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as { id?: unknown; version?: unknown; state?: { id?: unknown; version?: unknown } };
  return snapshot.id === id && typeof snapshot.version === 'number' && Number.isSafeInteger(snapshot.version)
    && snapshot.version > currentVersion && snapshot.state?.id === id && snapshot.state.version === snapshot.version;
}
