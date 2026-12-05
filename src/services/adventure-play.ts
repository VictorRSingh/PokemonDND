import { createHash } from 'node:crypto';
import { and,eq,inArray,sql } from 'drizzle-orm';
import { resolveTrainerSkill, trainerSkillModifier, type TrainerSkillModifier } from '@/engine/core/trainer-skill';
import { adventureTrainerProfile } from './adventure-trainers';
import { declineOccurrence, discoverEncounter, discoverOnArrival, prepareOccurrence, settleOccurrence } from './adventure-encounters';
import { campaignEncounters } from '@/db/schema/campaigns';
import type { AdventureChoice, EncounterChoice, SceneEntry } from '@/engine/core/adventure';
import type { AdventureCommand } from '@/lib/adventure-input';
import { ApiError } from '@/lib/game-api';
import { writeAdventure, type AdventureTx } from './adventure-store';
import { campaignPermissions } from './campaign-permissions';
import {buyShopItem,useWorldMedicine} from './capture-inventory';
import {healAtBellwater} from './world-recovery';

type Visit = { campaign_id:string; run_id:string; visit_id:string; definition_id:string; region_id:string; location_key:string;
  ordinal:number; scene_key:string; choices:SceneEntry[]; mode:'structured'|'open-ended'; seed:string };
type RequestKind = 'choice'|'travel'|'skill'|'text';
type Intent = { choiceId?:string; connectionId?:string; text?:string; check?:TrainerSkillModifier };
type StoredRequest = {id:string; kind:RequestKind; payload:Intent; status:string; member_id:string; trainer_id:string; trainer_name:string; skill_profile:unknown; eligible:boolean};

async function currentVisit(tx:AdventureTx,id:string,visitId:string,linkedCommand:boolean){
  const {rows:[visit]}=await tx.execute<Visit>(sql`
    select run.campaign_id,run.id as run_id,run.definition_id,run.seed,def.mode,def.region_id,visit.id as visit_id,visit.ordinal,visit.scene_key,
      scene.location_key,scene.choices
    from campaign_progress progress join adventure_runs run on run.id=progress.run_id and run.campaign_id=progress.campaign_id
    join adventure_definitions def on def.id=run.definition_id
    join adventure_visits visit on visit.id=progress.visit_id and visit.run_id=run.id
    join adventure_scenes scene on scene.definition_id=def.id and scene.key=visit.scene_key
    where progress.campaign_id=${id} and run.status='running' and visit.id=${visitId}
  `);
  if(!visit)throw new ApiError(409,'This scene is no longer current.');
  const blocking=await tx.execute(sql`select 1 from adventure_encounter_links
    where campaign_id=${id} and visit_id=${visitId} and status in ('discovered','linked')`);
  if(!linkedCommand&&blocking.rows.length)throw new ApiError(409,'Resolve the current encounter before continuing.');
  return visit;
}

async function requireNoPending(tx:AdventureTx,visit:Visit,except:string|null){
  const {rows}=await tx.execute(sql`select 1 from adventure_requests where visit_id=${visit.visit_id}
    and status='pending' and id is distinct from ${except}::uuid limit 1`);
  if(rows.length)throw new ApiError(409,'Resolve the scene’s pending requests before leaving.');
}

async function travelTo(tx:AdventureTx,id:string,visit:Visit,connectionId:string,except:string|null){
  const {rows:[destination]}=await tx.execute<{key:string;title:string;choices:SceneEntry[]}>(sql`
    select scene.key,location.name as title,scene.choices from adventure_connections edge
    join adventure_locations location on location.region_id=edge.region_id and location.key=edge.destination
    join adventure_scenes scene on scene.definition_id=${visit.definition_id} and scene.location_key=edge.destination
    where edge.region_id=${visit.region_id} and edge.origin=${visit.location_key} and edge.key=${connectionId}
  `);
  if(!destination)throw new ApiError(409,'This destination is unavailable from the current location.');
  await requireNoPending(tx,visit,except);
  const {rows:[next]}=await tx.execute<{id:string}>(sql`insert into adventure_visits(run_id,definition_id,scene_key,ordinal)
    values (${visit.run_id},${visit.definition_id},${destination.key},${visit.ordinal+1}) returning id`);
  await tx.execute(sql`update campaign_progress set visit_id=${next.id} where campaign_id=${id} and run_id=${visit.run_id}`);
  const random=destination.choices.find((item):item is EncounterChoice=>item.kind==='encounter'&&item.trigger==='random');
  const discovery=random?await discoverOnArrival(tx,{...visit,scene_key:destination.key,visit_id:next.id,ordinal:visit.ordinal+1},random):undefined;
  return {visitId:next.id,title:destination.title,discovery};
}

async function queue(tx:AdventureTx,visit:Visit,memberId:string,trainerId:string,kind:RequestKind,payload:Intent){
  const {rows:[pending]}=await tx.execute<{total:number}>(sql`select count(*)::integer as total from adventure_requests
    where visit_id=${visit.visit_id} and status='pending'`);
  if(pending.total>=50)throw new ApiError(409,'Resolve or withdraw outstanding scene requests before adding another.');
  const {rows:[request]}=await tx.execute<{id:string}>(sql`insert into adventure_requests(campaign_id,run_id,visit_id,member_id,trainer_id,kind,payload)
    values (${visit.campaign_id},${visit.run_id},${visit.visit_id},${memberId},${trainerId},${kind},${JSON.stringify(payload)}::jsonb) returning id`);
  return request.id;
}

async function saveOutcome(tx:AdventureTx,requestId:string,status:'accepted'|'rejected'|'cancelled',outcome:Record<string,unknown>){
  await tx.execute(sql`update adventure_requests set status=${status},outcome=${JSON.stringify(outcome)}::jsonb where id=${requestId}`);
}

async function finishRun(tx:AdventureTx,visit:Visit,except:string|null){
  await requireNoPending(tx,visit,except);
  const unmet=await tx.execute(sql`select 1 from adventure_objective_progress progress
    join adventure_objectives goal on goal.definition_id=progress.definition_id and goal.key=progress.objective_key
    where progress.run_id=${visit.run_id} and goal.required and progress.status<>'completed' limit 1`);
  if(unmet.rows.length)throw new ApiError(409,'Complete the required objectives before finishing.');
  await tx.execute(sql`update adventure_runs set status='completed' where id=${visit.run_id}`);
}

function getChoice(visit:Visit,key:string|undefined){
  const choice=visit.choices.find(candidate=>candidate.key===key);
  if(!choice||choice.kind==='encounter')throw new ApiError(404,'Choice not found in the current scene.');
  return choice;
}

async function applyChoice(tx:AdventureTx,visit:Visit,choice:AdventureChoice,requestId:string){
  if(!await objectiveRequirementsMet(tx,visit.run_id,choice))throw new ApiError(409,'Complete the required objectives before taking this action.');
  if(choice.objective&&!await completeObjective(tx,visit.run_id,choice.objective)) {
    throw new ApiError(409,'That objective has already been resolved.');
  }
  if(choice.kind==='choice'&&choice.finish)await finishRun(tx,visit,requestId);
  return {message:choice.outcome,objective:choice.objective,completed:choice.kind==='choice'&&choice.finish===true};
}

async function completeObjective(tx:AdventureTx,runId:string,objective:string) {
  const {rows:[goal]}=await tx.execute<{depends_on:string[]}>(sql`select goal.depends_on from adventure_objective_progress progress
    join adventure_objectives goal on goal.definition_id=progress.definition_id and goal.key=progress.objective_key
    where progress.run_id=${runId} and progress.objective_key=${objective} and progress.status='open'`);
  if(!goal)return false;
  const {rows:[unmet]}=await tx.execute(sql`select 1 from unnest(${sql.param(goal.depends_on)}::text[]) dependency(key)
    where not exists(select 1 from adventure_objective_progress progress where progress.run_id=${runId}
      and progress.objective_key=dependency.key and progress.status='completed') limit 1`);
  if(unmet)throw new ApiError(409,'Complete this objective’s prerequisites first.');
  const {rows}=await tx.execute(sql`update adventure_objective_progress set status='completed'
    where run_id=${runId} and objective_key=${objective} and status='open' returning objective_key`);
  return rows.length>0;
}

async function objectiveRequirementsMet(tx:AdventureTx,runId:string,choice:{requires?:string[]}){
  for(const key of choice.requires??[]){
    const {rows}=await tx.execute(sql`select 1 from adventure_objective_progress where run_id=${runId} and objective_key=${key} and status='completed'`);
    if(!rows.length)return false;
  }
  return true;
}

type SkillChoice = Extract<AdventureChoice,{kind:'skill'}>;

async function resolveCheck(tx:AdventureTx,visit:Visit,choice:SkillChoice,requestId:string,actor:{
  memberId:string;trainerId:string;trainerName:string;
},check:TrainerSkillModifier,ruling?:{reason:string;modifier?:number;face?:number}){
  const seed=createHash('sha256').update(JSON.stringify([visit.seed,visit.scene_key,actor.trainerId,choice.key]))
    .digest().readUInt32LE(0);
  const roll=resolveTrainerSkill(ruling?.modifier??check.modifier,choice.dc,seed,ruling?.face);
  const objective=roll.success&&choice.objective&&await completeObjective(tx,visit.run_id,choice.objective)
    ?choice.objective:undefined;
  const outcome={...check,...roll,skill:choice.skill,objective,
    message:roll.success?choice.outcome:choice.failureOutcome??'The skill check did not meet the target.'};
  await saveOutcome(tx,requestId,'accepted',{...outcome,reason:ruling?.reason});
  return {kind:'skill-resolved',detail:{...actor,...outcome,requestId,hideDC:choice.hideDC,choice:choice.label},
    result:{requestId}};
}

export function playAdventure(id:string,user:string,input:AdventureCommand){
  return writeAdventure(id,user,'play',input,async(tx,access)=>{
    const permissions=campaignPermissions(access);
    const manager=permissions.owner||permissions.dm;
    const manual=manager&&access.campaign.dmMode!=='automated';
    if(!manager&&!permissions.player)throw new ApiError(403,'Adventure action permission required.');
    if(access.campaign.status!=='active')throw new ApiError(409,'Campaign must be active.');
    const action=input.command;
    const linkedCommand=action.kind==='prepare-encounter'||action.kind==='decline-encounter'||action.kind==='settle-encounter';
    const visit=await currentVisit(tx,id,action.visitId,linkedCommand);
    if(action.kind==='shop-buy'||action.kind==='shop-sell')return buyShopItem(tx,access,visit.region_id,visit.location_key,action.item,action.quantity,action.kind==='shop-sell');
    if(action.kind==='medicine-use'){await requireNoPending(tx,visit,null);return useWorldMedicine(tx,access,action.item,action.pokemonId);}
    if(action.kind==='heal-party')return healAtBellwater(tx,access,visit.region_id,visit.location_key);
    if(action.kind==='prepare-encounter'){
      if(access.campaign.playMode==='multiplayer'&&!manager)throw new ApiError(403,'The campaign manager controls shared encounter preparation.');
      const ongoing=await tx.select({id:campaignEncounters.id}).from(campaignEncounters)
        .where(and(eq(campaignEncounters.campaignId,id),inArray(campaignEncounters.status,['active','paused']))).limit(1);
      if(ongoing.length)throw new ApiError(409,'Resolve the ongoing battle before preparing this encounter.');
      return prepareOccurrence(tx,access,user,visit,action.linkId);
    }
    if(action.kind==='decline-encounter'){
      if(!manager)throw new ApiError(403,'Campaign manager permission required.');
      return declineOccurrence(tx,visit,action.linkId);
    }
    if(action.kind==='settle-encounter'){
      if(access.campaign.playMode==='multiplayer'&&!manager)throw new ApiError(403,'The campaign manager controls shared encounter results.');
      return settleOccurrence(tx,visit,action.linkId,action.encounterVersion);
    }
    if(action.kind==='gm-encounter'){
      if(!manual)throw new ApiError(403,'A human or assisted GM is required.');
      await requireNoPending(tx,visit,null);
      if(action.template.victory?.objective){
        const goal=await tx.execute(sql`select 1 from adventure_objectives where definition_id=${visit.definition_id} and key=${action.template.victory.objective}`);
        if(!goal.rows.length)throw new ApiError(400,'Encounter references an unknown objective.');
      }
      const discovery=await discoverEncounter(tx,visit,'gm','gm:'+visit.visit_id,action.template);
      return {kind:'encounter-discovered',detail:{discovery},result:{linkId:discovery.id}};
    }
    if(action.kind==='discover-encounter'){
      if(access.campaign.playMode==='multiplayer'&&!manager)throw new ApiError(403,'The campaign manager controls shared encounter discovery.');
      await requireNoPending(tx,visit,null);
      const choice=visit.choices.find((item):item is EncounterChoice=>item.kind==='encounter'&&item.key===action.choiceId&&item.trigger!=='random');
      if(!choice)throw new ApiError(404,'Encounter opportunity not found in this scene.');
      if(!await objectiveRequirementsMet(tx,visit.run_id,choice))throw new ApiError(409,'Complete the required objectives before starting this encounter.');
      if(choice.trigger==='wild'&&!permissions.createEncounter)throw new ApiError(403,'Wild encounter creation permission required.');
      const discovery=await discoverEncounter(tx,visit,choice.trigger,choice.key,choice.template);
      return {kind:'encounter-discovered',detail:{discovery},result:{linkId:discovery.id}};
    }
    if(action.kind==='withdraw'){
      const {rows:[request]}=await tx.execute<{id:string}>(sql`select id from adventure_requests where id=${action.requestId}
        and campaign_id=${id} and run_id=${visit.run_id} and visit_id=${visit.visit_id} and member_id=${access.membership.id}
        and status='pending'`);
      if(!request)throw new ApiError(404,'Your pending request was not found in this scene.');
      await saveOutcome(tx,request.id,'cancelled',{});
      return {kind:'request-withdrawn',detail:{requestId:request.id,memberId:access.membership.id}};
    }
    if(action.kind==='end'){
      if(!manager)throw new ApiError(403,'Campaign manager permission required.');
      await requireNoPending(tx,visit,null);
      await tx.execute(sql`update adventure_runs set status='ended' where id=${visit.run_id}`);
      return {kind:'adventure-ended',detail:{runId:visit.run_id,message:action.reason}};
    }
    if(action.kind==='finish'){
      if(!manager)throw new ApiError(403,'Campaign manager permission required.');
      if(visit.mode!=='open-ended')throw new ApiError(409,'Use the scene’s ending choice to complete this adventure.');
      await finishRun(tx,visit,null);
      return {kind:'adventure-finished',detail:{runId:visit.run_id,message:'The party completed the adventure.'}};
    }
    if(action.kind==='adjudicate'){
      if(!manager)throw new ApiError(403,'Campaign manager permission required.');
      const {rows:[request]}=await tx.execute<StoredRequest>(sql`
        select req.id,req.kind,req.payload,req.status,req.member_id,req.trainer_id,trainer.name as trainer_name,trainer.skill_profile,
          (member.status='active' and member.is_player) as eligible
        from adventure_requests req join campaign_members member on member.id=req.member_id and member.campaign_id=${id}
        join campaign_characters trainer on trainer.id=req.trainer_id and trainer.member_id=member.id
        where req.id=${action.requestId} and req.visit_id=${visit.visit_id} and req.run_id=${visit.run_id}
      `);
      if(!request)throw new ApiError(404,'Request not found in this scene.');
      if(request.status!=='pending')throw new ApiError(409,'That request has already been resolved.');
      if((request.kind==='text'||request.kind==='skill')&&!manual)throw new ApiError(403,'This ruling requires a human or assisted GM.');
      if(action.accept&&!request.eligible)throw new ApiError(409,'The requesting trainer is no longer active. You can decline the request.');
      if((action.modifier!==undefined||action.face!==undefined)&&(!action.accept||request.kind!=='skill')) {
        throw new ApiError(400,'Dice and modifiers apply only to an accepted skill check.');
      }
      const detail={memberId:request.member_id,trainerId:request.trainer_id,requestId:request.id};
      if(!action.accept){
        await saveOutcome(tx,request.id,'rejected',{reason:action.reason});
        return {kind:'request-rejected',detail};
      }
      if(request.kind==='text'){
        await saveOutcome(tx,request.id,'accepted',{reason:action.reason});
        return {kind:'narrative-resolved',detail:{...detail,message:'A trainer’s local request was adjudicated.'}};
      }
      if(request.kind==='travel'){
        const {discovery,...next}=await travelTo(tx,id,visit,request.payload.connectionId!,request.id);
        await saveOutcome(tx,request.id,'accepted',{reason:action.reason,...next});
        return {kind:'party-travelled',detail:{...detail,...next,discovery},result:{visitId:next.visitId,...(discovery&&{linkId:discovery.id})}};
      }
      const choice=getChoice(visit,request.payload.choiceId);
      if(request.kind==='choice'&&choice.kind==='choice'){
        const outcome=await applyChoice(tx,visit,choice,request.id);
        await saveOutcome(tx,request.id,'accepted',{reason:action.reason,...outcome});
        return {kind:'choice-resolved',detail:{...detail,...outcome,runId:visit.run_id,choice:choice.label}};
      }
      if(choice.kind!=='skill'||request.kind!=='skill')throw new ApiError(409,'The saved request does not match this check.');
      const check=request.payload.check??trainerSkillModifier(adventureTrainerProfile(request.skill_profile),choice.skill,choice.ability);
      return resolveCheck(tx,visit,choice,request.id,{
        memberId:request.member_id,trainerId:request.trainer_id,trainerName:request.trainer_name,
      },check,action);
    }
    if(action.kind==='travel'&&manager){
      const next=await travelTo(tx,id,visit,action.connectionId,null);
      return {kind:'party-travelled',detail:next,result:{visitId:next.visitId,...(next.discovery&&{linkId:next.discovery.id})}};
    }
    if(!permissions.player)throw new ApiError(403,'A player-controlled trainer is required for this action.');
    const {rows:[trainer]}=await tx.execute<{id:string;name:string;skill_profile:unknown}>(sql`
      select id,name,skill_profile from campaign_characters where member_id=${access.membership.id}
    `);
    if(!trainer)throw new ApiError(409,'Choose or create a campaign trainer before taking local actions.');
    const memberId=access.membership.id;
    const actor={memberId,trainerId:trainer.id};
    if(action.kind==='travel'){
      const valid=await tx.execute(sql`select 1 from adventure_connections where region_id=${visit.region_id}
        and origin=${visit.location_key} and key=${action.connectionId}`);
      if(!valid.rows.length)throw new ApiError(409,'This destination is unavailable from the current location.');
      const requestId=await queue(tx,visit,memberId,trainer.id,'travel',{connectionId:action.connectionId});
      return {kind:'travel-requested',detail:{...actor,requestId},result:{requestId}};
    }
    if(action.kind==='request'){
      if(access.campaign.dmMode==='automated')throw new ApiError(409,'Use a selectable action. Free-text requests need a human or assisted GM.');
      const requestId=await queue(tx,visit,memberId,trainer.id,'text',{text:action.text});
      return {kind:'narrative-requested',detail:{...actor,requestId},result:{requestId}};
    }
    const choice=getChoice(visit,action.choiceId);
    const attempted=await tx.execute(sql`select 1 from adventure_requests request join adventure_visits used
      on used.id=request.visit_id and used.run_id=request.run_id
      where request.run_id=${visit.run_id} and request.trainer_id=${trainer.id} and used.scene_key=${visit.scene_key}
      and request.kind=${choice.kind} and request.payload->>'choiceId'=${choice.key} and request.status in ('pending','accepted') limit 1`);
    if(attempted.rows.length)throw new ApiError(409,'Your trainer already submitted this scene action.');
    if(choice.kind==='skill'){
      const check=trainerSkillModifier(adventureTrainerProfile(trainer.skill_profile),choice.skill,choice.ability);
      const requestId=await queue(tx,visit,memberId,trainer.id,'skill',{choiceId:choice.key,check});
      if(access.campaign.dmMode==='automated')return resolveCheck(tx,visit,choice,requestId,{...actor,trainerName:trainer.name},check);
      return {kind:'skill-requested',detail:{...actor,requestId},result:{requestId}};
    }
    const requestId=await queue(tx,visit,memberId,trainer.id,choice.kind,{choiceId:choice.key});
    if(!manager&&access.campaign.playMode==='multiplayer'){
      return {kind:choice.kind+'-requested',detail:{...actor,requestId},result:{requestId}};
    }
    const outcome=await applyChoice(tx,visit,choice,requestId);
    await saveOutcome(tx,requestId,'accepted',outcome);
    return {kind:'choice-resolved',detail:{...actor,...outcome,runId:visit.run_id,choice:choice.label},result:{requestId}};
  });
}
