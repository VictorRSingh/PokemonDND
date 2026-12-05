import type {EncounterState} from './types';
import type {CombatAction} from './persistent-combat';
export type Lobby = {owners:Record<string,string>; ready:Record<string,boolean>};
export type Principal = {memberId:string; manager:boolean; player:boolean; automated:boolean; override?:boolean};
export function multiplayerStartChecks(s:EncounterState,lobby:Lobby){
 const owners=new Set(Object.values(lobby.owners));
 return {total:owners.size,ready:[...owners].filter(id=>lobby.ready[id]===true).length,
  ownedActive:s.combatants.some(c=>c.kind==='pokemon'&&c.sideId==='side-0'&&c.deployment==='active'&&lobby.owners[c.id])};
}
export function requiredPlayersReady(lobby:Lobby,activePlayers:ReadonlySet<string>){
 const registered=new Set(Object.values(lobby.owners));
 return activePlayers.size>=2 && [...activePlayers].every(member=>registered.has(member)&&lobby.ready[member]===true);
}
export function registeredTrainersEligible(lobby:Lobby,members:ReadonlySet<string>){
 return Object.values(lobby.owners).every(id=>members.has(id));
}
export function authorizeMultiplayer(s:EncounterState,lobby:Lobby,p:Principal,c:CombatAction,rosterMember?:string):string|undefined {
 const owns=(id:string)=>p.player&&lobby.owners[id]===p.memberId;
 if(c.action==='remove-setup'||c.action==='deploy-setup'){
  const target=s.combatants.find(x=>x.id===c.actorId);
  if(s.status!=='setup'||target?.kind!=='pokemon')return 'Setup Pokémon required';
  if(target.sideId==='side-1')return p.manager&&c.action==='remove-setup'?undefined:'DM permission required';
  return owns(c.actorId)?undefined:'Combatant ownership required';
 }
 if(c.action==='register'){
  if(c.side===1)return p.manager&&c.selection.kind==='species'?undefined:'Enemy registration requires DM and generated species';
  if(c.selection.kind!=='roster'||!rosterMember)return 'Allied Pokémon must come from an active campaign roster';
  if(!p.player||rosterMember!==p.memberId)return 'Roster ownership required';
  return undefined;
 }
 if(c.action==='start'){
  const checks=multiplayerStartChecks(s,lobby);
  return !p.manager?'DM permission required':checks.total<2?'At least two player trainers are required':checks.ready<checks.total?'All registered trainers must be ready':!checks.ownedActive?'Owned active ally required':undefined;
 }
 if(c.action==='ai')return p.manager&&p.automated?undefined:'Automated DM permission required';
 if(c.action==='ruling'&&p.automated)return 'Manual ruling disabled in automated multiplayer';
 if(['configure','map','place','environment','ruling'].includes(c.action))return p.manager?undefined:'DM permission required';
 if(!('actorId' in c))return 'Unsupported command';
 const override=p.manager&&!p.automated&&p.override===true;
 const enemy=p.manager&&!p.automated&&s.combatants.some(x=>x.id===c.actorId&&x.sideId==='side-1');
 if(!override&&!enemy&&!owns(c.actorId))return 'Combatant ownership required';
 if(c.action==='switch'&&!override&&!enemy&&!owns(c.incomingId))return 'Reserve ownership required';
 if(c.action==='move'&&!override&&!enemy&&(c.decline||c.reactions?.length))return 'DM must resolve opportunity reactions';
 return undefined;
}
export function setReady(s:EncounterState,lobby:Lobby,p:Principal,ready:boolean):Lobby {
 if(s.status!=='setup'||!p.player||!s.combatants.some(c=>c.kind==='pokemon'&&c.deployment==='active'&&lobby.owners[c.id]===p.memberId))throw Error('Select an active Pokémon before setting readiness');
 return {...lobby,ready:{...lobby.ready,[p.memberId]:ready}};
}
