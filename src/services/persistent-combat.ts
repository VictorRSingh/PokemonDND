import {registeredTrainersEligible,authorizeMultiplayer,setReady} from '@/engine/core/multiplayer';
import {recordCompletion} from './persistent-history';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { and,eq } from 'drizzle-orm';
import { db } from '@/db';
import { campaigns,campaignMembers,campaignCharacters,campaignPokemon,campaignEncounters as encounters,campaignEncounterEvents as events } from '@/db/schema/campaigns';
import { createGameDataRegistry,type GameDataRegistry } from '@/engine/data/registry';
import { applyCombat,type CombatAction } from '@/engine/core/persistent-combat';
import { publicEncounter,canManageEncounter } from '@/engine/core/persistent-lifecycle';
import { PendingDice } from '@/engine/core/random';
import { ApiError } from '@/lib/game-api';
import { requireCampaignMember,campaignPermissions } from './campaign-permissions';
import { requireLegacyEncounter } from './encounter-model';
let registry:GameDataRegistry|undefined;
function data(){const load=(name:string)=>JSON.parse(readFileSync(join(process.cwd(),'public','data',name+'.json'),'utf8'));return registry??=createGameDataRegistry(load('pokemon_master_list'),load('move_list'),load('nature_list'));}
export async function executePersistentCombat(user:string,campaignId:string,id:string,version:number,command:CombatAction|{action:'ready';ready:boolean},faces:readonly (number|null)[]=[],override=false){
 return db.transaction(async tx=>{
  await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for('update');
  const access=await requireCampaignMember(user,campaignId,tx);
  const [row]=await tx.select().from(encounters).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId))).for('update');
  if(!row)throw new ApiError(404,'Encounter not found');
  requireLegacyEncounter(row.state);
  if(row.archivedAt)throw new ApiError(409,'This encounter is archived. Restore it before making changes.');
  const permissions=campaignPermissions(access);const principal={memberId:access.membership.id,manager:permissions.owner||permissions.dm,player:permissions.player,automated:access.campaign.dmMode==='automated',override};
  if(access.campaign.playMode==='multiplayer'&&!row.lobby)throw new ApiError(409,'This encounter has no multiplayer preparation record.');
  if(!row.lobby&&!canManageEncounter(campaignPermissions(access),row.createdBy,user,access.campaign.playMode==='solo'))throw new ApiError(403,'Encounter management permission required');
  if(['ruling','configure','map','place','environment'].includes(command.action)&&!campaignPermissions(access).owner&&!campaignPermissions(access).dm)throw new ApiError(403,'DM permission required');
  if(access.campaign.status!=='active')throw new ApiError(409,'Campaign must be active');
  if(row.version!==version)throw new ApiError(409,'Stale encounter version');
  const roster=command.action==='register'&&command.selection.kind==='roster'?await tx.select({id:campaignPokemon.id,memberId:campaignMembers.id,trainerId:campaignCharacters.id,trainerName:campaignCharacters.name,name:campaignPokemon.name,number:campaignPokemon.number,data:campaignPokemon.data}).from(campaignPokemon).innerJoin(campaignCharacters,eq(campaignPokemon.characterId,campaignCharacters.id)).innerJoin(campaignMembers,eq(campaignCharacters.memberId,campaignMembers.id)).where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.status,'active'),eq(campaignMembers.isPlayer,true),eq(campaignPokemon.id,command.selection.pokemonId))):[];
  let lobby=row.lobby;
  if(command.action==='ready'){
   if(!lobby)throw new ApiError(409,'Multiplayer lobby required');
   try{lobby=setReady(row.state,lobby,principal,command.ready);}catch(e){throw new ApiError(409,e instanceof Error?e.message:'Invalid readiness');}
   const state={...row.state,version:version+1};
   const [updated]=await tx.update(encounters).set({state,lobby,version:state.version,updatedAt:new Date()}).where(and(eq(encounters.id,id),eq(encounters.version,version))).returning();
   if(!updated)throw new ApiError(409,'Stale encounter version');
   await tx.insert(events).values({encounterId:id,version:state.version,actorId:user,kind:'ready',details:{ready:command.ready}});
   return {...updated,state:publicEncounter(state),message:'Readiness updated',rolls:[]};
  }
  if(lobby){
   const reason=authorizeMultiplayer(row.state,lobby,principal,command,roster[0]?.memberId);if(reason)throw new ApiError(403,reason);
   if(command.action==='start'){
    const active=await tx.select({id:campaignMembers.id}).from(campaignMembers).where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.status,'active'),eq(campaignMembers.isPlayer,true)));
    if(!registeredTrainersEligible(lobby,new Set(active.map(member=>member.id))))throw new ApiError(409,'Registered trainer is no longer active');
   }
  }
  const r=data();let result:ReturnType<typeof applyCombat>;
  try{result=applyCombat(row.state,r,command,roster,access.campaign.settings.difficulty==='easy'?'easy':access.campaign.settings.difficulty==='hard'?'hard':'normal',access.campaign.dmMode==='automated',faces);}catch(e){if(e instanceof PendingDice){const {value:_,...prompt}=e.prompt;return {pendingDice:prompt,version:row.version};}throw new ApiError(409,e instanceof Error?e.message:'Invalid combat action');}
  const state=result.result.state;
  if(lobby&&command.action==='register'&&command.side===0&&roster[0]){
   const member=roster[0].memberId;const owners={...lobby.owners};
   for(const c of state.combatants)if(c.id===roster[0].id||c.id===`trainer-${roster[0].trainerId}`)owners[c.id]=member;
   lobby={owners,ready:{...lobby.ready,[member]:false}};
  }
  if(lobby&&(command.action==='remove-setup'||command.action==='deploy-setup')){
   const owners=Object.fromEntries(Object.entries(lobby.owners).filter(([id])=>state.combatants.some(c=>c.id===id)));
   const ready={...lobby.ready};const member=lobby.owners[command.actorId];if(member)ready[member]=false;
   lobby={owners,ready};
  }
  if(state.version<=version)throw new ApiError(409,'No state transition');
  const [updated]=await tx.update(encounters).set({state,lobby,status:state.status,version:state.version,updatedAt:new Date()}).where(and(eq(encounters.id,id),eq(encounters.version,version))).returning();
  if(!updated)throw new ApiError(409,'Stale encounter version');
  await tx.insert(events).values({encounterId:id,version:state.version,actorId:user,kind:command.action,details:{message:result.result.message,rolls:result.rolls,command,override}});
  await recordCompletion(tx,updated,row.state.turn?.round??1,user);
  return {...updated,state:publicEncounter(state),message:result.result.message,rolls:result.rolls};
 });
}
