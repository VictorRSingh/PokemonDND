import {registeredTrainersEligible,requiredPlayersReady,authorizeMultiplayer,setReady} from '@/engine/core/multiplayer';
import {adventureTrainerProfile} from './adventure-trainers';
import {moveId as normalizeMoveId} from '@/engine/data/normalize/pokemon';
import {recordCompletion} from './persistent-history';
import {encounterProgressionContext,recordProgressionCombat,releaseProgressionRoster,verifyProgressionLaunch,finishProgressionHealth} from './encounter-progression';
import {assertPokemonFree} from './travelling-team';
import {captureContext,commitCapture,potionContext,commitPotion,finishBattleMoney} from './capture-inventory';
import { recordDirectBattleStart } from './campaign-start';
import { gameData } from './game-data';
import {finishBattleXp} from './battle-xp';
import { and,eq } from 'drizzle-orm';
import { adventureEncounterLinks, campaignProgress } from '@/db/schema/adventures';
import { db } from '@/db';
import { campaigns,campaignMembers,campaignCharacters,campaignPokemon,campaignEncounters as encounters,campaignEncounterEvents as events } from '@/db/schema/campaigns';
import { applyCombat,type CombatAction } from '@/engine/core/persistent-combat';
import { canManageEncounter } from '@/engine/core/persistent-lifecycle';
import {effectiveDifficulty} from '@/engine/core/battle-preferences';
import { PendingDice } from '@/engine/core/random';
import { ApiError } from '@/lib/game-api';
import { requireCampaignMember,campaignPermissions } from './campaign-permissions';
import { isV2Combat, readEncounter, visibleEncounter, type StoredCombat } from './encounter-model';
import { authorizeV2, v2OnlyCommand, type SavedCombatCommand } from '@/engine/core/v2/access';
import { applyV2Combat } from '@/engine/core/v2/combat';
import type { V2Command, V2Encounter, V2Events } from '@/engine/core/v2/types';
import type { DicePrompt } from '@/engine/core/random';
export const v2GridCells = 15 * 15;
export const v2MaxPath = v2GridCells * 13;
export const v2MaxFaces = v2GridCells * 64;

export async function executePersistentCombat(user:string,campaignId:string,id:string,version:number,command:SavedCombatCommand,faces:readonly (number|null)[]=[],override=false){
 return db.transaction(async tx=>{
  await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for('update');
  const access=await requireCampaignMember(user,campaignId,tx);
  const [row]=await tx.select().from(encounters).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId))).for('update');
  if(!row)throw new ApiError(404,'Encounter not found');
  const previous=readEncounter(row);
  const v2=isV2Combat(previous);
  if(row.archivedAt)throw new ApiError(409,'This encounter is archived. Restore it before making changes.');
  const permissions=campaignPermissions(access);const principal={memberId:access.membership.id,manager:permissions.owner||permissions.dm,player:permissions.player,automated:access.campaign.dmMode==='automated',override};
  if(access.campaign.playMode==='multiplayer'&&!row.lobby)throw new ApiError(409,'This encounter has no multiplayer preparation record.');
  if(!row.lobby&&!canManageEncounter(campaignPermissions(access),row.createdBy,user,access.campaign.playMode==='solo'))throw new ApiError(403,'Encounter management permission required');
  if(!v2&&['ruling','configure','map','place','environment'].includes(command.action)&&!campaignPermissions(access).owner&&!campaignPermissions(access).dm)throw new ApiError(403,'DM permission required');
  if(access.campaign.status!=='active')throw new ApiError(409,'Campaign must be active');
  if(row.version!==version)throw new ApiError(409,'Stale encounter version');
  const rosterRows=command.action==='register'&&command.selection.kind==='roster'?await tx.select({id:campaignPokemon.id,memberId:campaignMembers.id,trainerId:campaignCharacters.id,trainerName:campaignCharacters.name,skillProfile:campaignCharacters.skillProfile,name:campaignPokemon.name,number:campaignPokemon.number,data:campaignPokemon.data}).from(campaignPokemon).innerJoin(campaignCharacters,eq(campaignPokemon.characterId,campaignCharacters.id)).innerJoin(campaignMembers,eq(campaignCharacters.memberId,campaignMembers.id)).where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.status,'active'),eq(campaignMembers.isPlayer,true),eq(campaignPokemon.id,command.selection.pokemonId))):[];
  const roster=rosterRows.map(({skillProfile,...r})=>({...r,trainerControlLevel:adventureTrainerProfile(skillProfile).level}));
  let lobby=row.lobby;
  let state:StoredCombat;
  let message:string;
  let rolls:readonly DicePrompt[]=[];
  let entryEvents:V2Events|undefined;
  let legacyTargetResults:import('@/engine/core/attack-breakdown').MoveTargetResolution[]|undefined;
  let caughtPokemonId:string|null=null;

  if(v2){
   const reason=authorizeV2(previous,lobby,principal,command,roster[0]?.memberId);
   if(reason)throw new ApiError(403,reason);
  }else if(v2OnlyCommand(command)||faces.length>200||command.action==='move'&&(command.path.length>30||(command.reactions?.length??0)>12)){
   throw new ApiError(400,'Invalid command or payload for legacy combat');
  }

  if(!v2&&lobby&&command.action!=='ready'){
   const reason=authorizeMultiplayer(previous,lobby,principal,command as CombatAction,roster[0]?.memberId);
   if(reason)throw new ApiError(403,reason);
  }
  if(v2&&previous.status==='setup'){
   const [link]=await tx.select({status:adventureEncounterLinks.status,visit:adventureEncounterLinks.visitId,current:campaignProgress.visitId})
    .from(adventureEncounterLinks).leftJoin(campaignProgress,eq(campaignProgress.campaignId,campaignId))
    .where(and(eq(adventureEncounterLinks.campaignId,campaignId),eq(adventureEncounterLinks.encounterId,id)));
   if(link&&(link.status!=='linked'||link.visit!==link.current))throw new ApiError(409,'This linked preparation is no longer current.');
  }
  if(command.action==='start'&&!principal.manager)throw new ApiError(403,'Only an owner or GM can launch a battle.');
  if(command.action==='start'&&lobby){
   const active=await tx.select({id:campaignMembers.id}).from(campaignMembers).where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.status,'active'),eq(campaignMembers.isPlayer,true)));
   const members=new Set(active.map(member=>member.id));
   const eligible=v2?previous.teams.every(team=>members.has(team.memberId)):registeredTrainersEligible(lobby,members);
   if(!eligible)throw new ApiError(409,'Registered trainer is no longer active');
   const readyMap=lobby?.ready??{};
   const requiredReady=v2
    ? members.size>=2&&[...members].every(member=>previous.teams.some(team=>team.memberId===member)&&readyMap[member]===true)
    : requiredPlayersReady(lobby,members);
   if(!requiredReady)throw new ApiError(409,'At least two active player trainers must be registered and ready before launch');
  }

  const policyRevision=access.campaign.settings.progressionRevision;
  const progression=v2&&policyRevision ? await encounterProgressionContext(tx,row) : undefined;
  if (command.action==='start' && previous.status==='setup' && policyRevision) {
   if (v2) await verifyProgressionLaunch(tx,previous,!!progression);
   else await assertPokemonFree(tx,campaignId,previous.combatants.filter(actor=>actor.kind==='pokemon'&&actor.sideId==='side-0').map(actor=>actor.id),id);
  }

  try {
   if(command.action==='ready'){
    if(!lobby)throw new ApiError(409,'Multiplayer lobby required');
    if(version===2147483647)throw new ApiError(409,'Encounter revision limit reached');
    lobby=v2?{owners:{},ready:{...lobby.ready,[principal.memberId]:command.ready}}:setReady(previous,lobby,principal,command.ready);
    state={...previous,version:version+1};
    message='Readiness updated';
   }else if(v2){
    if(command.action==='trainer')throw new ApiError(403,'Trainer tactical actions are unavailable in v2');
    const capture=command.action==='capture'?await captureContext(tx,access,previous,command.actorId,command.targetId,command.ball):undefined;
    const pendingPotion=command.action==='move-reaction'&&previous.pendingMoveReaction?.command.action==='use-potion'
     ?previous.pendingMoveReaction.command:undefined;
    const potionCommand=command.action==='use-potion'?command:pendingPotion;
    const potion=potionCommand?await potionContext(tx,access,previous,potionCommand.actorId,potionCommand.item):undefined;
     const {result,rolls:resolvedRolls}=applyV2Combat(previous,version,command,{
     registry:gameData(),roster,capture,potion,difficulty:effectiveDifficulty(access.campaign.settings.difficulty,'campaign'),automated:principal.automated,
    },faces);
    state=result.state;
    message=result.message;
    rolls=resolvedRolls;
    entryEvents=result.events;
     if(potion&&entryEvents.item)await commitPotion(tx,potion.trainerId,entryEvents.item.item);
    if(command.action==='capture'&&capture&&entryEvents.capture){
      const target=previous.combatants.find(a=>a.id===command.targetId)!;
      caughtPokemonId=await commitCapture(tx,capture.trainerId,command.ball,target,entryEvents.capture.success,previous.combatants);
    }
    if(lobby)lobby=updateV2Readiness(previous,state,lobby,command,roster[0]?.memberId);
   }else{
    const legacy=command as CombatAction;
    const result=applyCombat(previous,gameData(),legacy,roster,effectiveDifficulty(access.campaign.settings.difficulty,'campaign'),principal.automated,faces);
    state=result.result.state;
    message=result.result.message;
    rolls=result.rolls;
    legacyTargetResults='targetResults' in result.result?result.result.targetResults as import('@/engine/core/attack-breakdown').MoveTargetResolution[]:undefined;
    if(lobby&&legacy.action==='register'&&legacy.side===0&&roster[0]){
     const member=roster[0].memberId;const owners={...lobby.owners};
     for(const c of state.combatants)if(c.id===roster[0].id||c.id===`trainer-${roster[0].trainerId}`)owners[c.id]=member;
     lobby={owners,ready:{...lobby.ready,[member]:false}};
    }
    if(lobby&&(legacy.action==='remove-setup'||legacy.action==='deploy-setup')){
     const owners=Object.fromEntries(Object.entries(lobby.owners).filter(([id])=>state.combatants.some(c=>c.id===id)));
     const ready={...lobby.ready};const member=lobby.owners[legacy.actorId];if(member)ready[member]=false;
     lobby={owners,ready};
    }
   }
  } catch(e) {
   if(e instanceof PendingDice){
    const {value:_,...prompt}=e.prompt;
    return {pendingDice:prompt,version:row.version};
   }
   if(e instanceof ApiError)throw e;
   throw new ApiError(409,e instanceof Error?e.message:'Invalid combat action');
  }
  if(state.version<=version)throw new ApiError(409,'No state transition');
  if(command.action==='start'&&previous.status==='setup'&&state.status==='active') {
   await recordDirectBattleStart(tx,access.campaign,user,id);
  }
  // Sketch changes a real roster slot only after the encounter command and its reactions resolve.
  if(isV2Combat(previous)&&isV2Combat(state)){
   for(const actor of state.combatants){
    if(!actor.teamId||!actor.sketchedMoveId||previous.combatants.find(p=>p.id===actor.id)?.sketchedMoveId===actor.sketchedMoveId)continue;
    const learned=gameData().getMove(actor.sketchedMoveId);
    const [saved]=await tx.select({data:campaignPokemon.data}).from(campaignPokemon).where(and(eq(campaignPokemon.id,actor.id),eq(campaignPokemon.characterId,actor.teamId))).for('update');
    const moves=saved?.data.selected_moves;
    if(!saved||!moves||!learned||!moves.some(m=>normalizeMoveId(m)==='sketch')||moves.some(m=>normalizeMoveId(m)===actor.sketchedMoveId))throw new ApiError(409,'Sketch roster slot changed; review the saved Pokemon.');
    await tx.update(campaignPokemon).set({data:{...saved.data,selected_moves:moves.map(m=>normalizeMoveId(m)==='sketch'?learned.name:m)},updatedAt:new Date()}).where(and(eq(campaignPokemon.id,actor.id),eq(campaignPokemon.characterId,actor.teamId)));
   }
  }
  const [updated]=await tx.update(encounters).set({state,lobby,status:state.status,version:state.version,updatedAt:new Date()}).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId),eq(encounters.version,version))).returning();
  if(!updated)throw new ApiError(409,'Stale encounter version');
  const moneyReward=isV2Combat(state)&&previous.status!=='completed'&&state.status==='completed'?await finishBattleMoney(tx,access,state):0;
  const details=command.action==='ready'?{ready:command.ready}:{message,rolls,command,override,...entryEvents,...(legacyTargetResults?{targetResults:legacyTargetResults}:{}),...(moneyReward?{moneyReward}:{}),...(caughtPokemonId?{caughtPokemonId}:{})};
  await tx.insert(events).values({encounterId:id,version:state.version,actorId:user,kind:command.action,details});
  await recordCompletion(tx,updated,isV2Combat(state)?Math.max(1,state.round):previous.turn?.round??1,user);
  if (progression && policyRevision && isV2Combat(previous) && isV2Combat(state) && command.action!=='ready' && command.action!=='trainer') {
   await recordProgressionCombat(tx,previous,state,command,entryEvents,policyRevision);
   if (previous.status!=='completed'&&state.status==='completed') {await finishProgressionHealth(tx,state);const rewards=await finishBattleXp(tx,state,access.campaign.playMode==='solo'&&access.campaign.dmMode==='automated');if(rewards.length)await tx.update(events).set({details:{...details,rewards}}).where(and(eq(events.encounterId,id),eq(events.version,state.version)));await releaseProgressionRoster(tx,updated);}
  }
  return {...visibleEncounter(updated),message,rolls,attackBreakdown:entryEvents?.attackBreakdown,targetResults:entryEvents?.targetResults??legacyTargetResults,...(entryEvents?.capture?{capture:entryEvents.capture,caughtPokemonId}:{})};
 });
}

function updateV2Readiness(previous:V2Encounter,state:V2Encounter,lobby:NonNullable<typeof encounters.$inferSelect.lobby>,command:V2Command,rosterMember?:string){
 if(previous.status!=='setup')return lobby;
 const editedActor=command.action==='remove-setup'||command.action==='deploy-setup'||command.action==='place'
  ? previous.combatants.find(actor=>actor.id===command.actorId):undefined;
 const changedMember=command.action==='register'&&command.side===0?rosterMember:previous.teams.find(team=>team.id===editedActor?.teamId)?.memberId;
 if(!changedMember)return lobby;
 const ready={...lobby.ready};
 if(state.teams.some(team=>team.memberId===changedMember))ready[changedMember]=false;
 else delete ready[changedMember];
 return {...lobby,ready};
}
