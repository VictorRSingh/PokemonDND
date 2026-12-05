import { createHash, randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { campaignEncounters } from '@/db/schema/campaigns';
import { generateAdventureBattle, validateEncounterPool, type AdventureBattleOutcome,
  type AdventureEncounterTemplate, type AdventureEncounterTrigger } from '@/engine/core/adventure-encounter';
import type { EncounterChoice } from '@/engine/core/adventure';
import { createRandom } from '@/engine/core/random';
import { ApiError } from '@/lib/game-api';
import type { AdventureTx } from './adventure-store';
import type { CampaignAccess } from './campaign-permissions';
import { gameData } from './game-data';
import { readEncounter, isV2Combat } from './encounter-model';
import { insertPersistentEncounter } from './persistent-encounters';

export type EncounterOrigin={campaign_id:string;run_id:string;visit_id:string;scene_key:string;seed:string;ordinal:number};
type Discovery={id:string;trigger:AdventureEncounterTrigger;choiceId:string;sceneKey:string;visitId:string;runId:string;
  seed:number;template:AdventureEncounterTemplate};
type Occurrence={id:string;status:'discovered'|'linked'|'settled'|'declined';encounter_id:string|null;discovery:Discovery|null};

export function occurrenceSeed(visit:EncounterOrigin,key:string) {
  return createHash('sha256').update(JSON.stringify([visit.seed,visit.scene_key,key])).digest().readUInt32LE(0);
}

export async function encounteredChoices(tx:AdventureTx,campaignId:string,runId:string,sceneKey:string){
  const {rows}=await tx.execute<{key:string}>(sql`
    select detail->'discovery'->>'choiceId' as key from adventure_events
    where campaign_id=${campaignId} and kind in ('encounter-discovered','party-travelled')
      and detail->'discovery'->>'runId'=${runId} and detail->'discovery'->>'sceneKey'=${sceneKey}
  `);
  return new Set(rows.map(row=>row.key));
}

export async function discoverEncounter(tx:AdventureTx,visit:EncounterOrigin,trigger:AdventureEncounterTrigger,
  choiceId:string,template:AdventureEncounterTemplate){
  if((await encounteredChoices(tx,visit.campaign_id,visit.run_id,visit.scene_key)).has(choiceId)) {
    throw new ApiError(409,'This encounter opportunity has already been used.');
  }
  try{validateEncounterPool(template,gameData());}
  catch(error){throw new ApiError(400,error instanceof Error?error.message:'Invalid encounter pool.');}
  const id=randomUUID();
  await tx.execute(sql`insert into adventure_encounter_links(id,campaign_id,run_id,visit_id,status)
    values (${id},${visit.campaign_id},${visit.run_id},${visit.visit_id},'discovered')`);
  return {id,trigger,choiceId,sceneKey:visit.scene_key,visitId:visit.visit_id,runId:visit.run_id,
    seed:occurrenceSeed(visit,choiceId),template} satisfies Discovery;
}

export async function discoverOnArrival(tx:AdventureTx,visit:EncounterOrigin,choice:EncounterChoice){
  const random=createRandom(occurrenceSeed(visit,choice.key+':arrival:'+visit.ordinal));
  if(random.nextInt(1,100)>choice.chancePercent!)return;
  if((await encounteredChoices(tx,visit.campaign_id,visit.run_id,visit.scene_key)).has(choice.key))return;
  return discoverEncounter(tx,visit,'random',choice.key,choice.template);
}

export async function readOccurrence(tx:AdventureTx,visit:Pick<EncounterOrigin,'campaign_id'|'run_id'|'visit_id'>,id?:string){
  const {rows:[link]}=await tx.execute<Occurrence>(sql`
    select link.id,link.status,link.encounter_id,
      (select event.detail->'discovery' from adventure_events event
       where event.campaign_id=link.campaign_id and event.kind in ('encounter-discovered','party-travelled')
       and event.detail->'discovery'->>'id'=link.id::text order by event.revision desc limit 1) as discovery
    from adventure_encounter_links link
    where link.campaign_id=${visit.campaign_id} and link.run_id=${visit.run_id} and link.visit_id=${visit.visit_id}
      and (${id??null}::uuid is null and link.status in ('discovered','linked') or link.id=${id??null}::uuid)
  `);
  return link;
}

function requireDiscovery(link:Occurrence|undefined){
  if(!link)throw new ApiError(404,'Encounter occurrence not found in the current scene.');
  if(!link.discovery)throw new ApiError(409,'This occurrence has no supported preparation record.');
  return link.discovery;
}

export async function prepareOccurrence(tx:AdventureTx,access:CampaignAccess,user:string,visit:EncounterOrigin,id:string){
  const link=await readOccurrence(tx,visit,id);
  const discovery=requireDiscovery(link);
  if(link.status!=='discovered')throw new ApiError(409,'This occurrence has already been handled.');
  const battle=await insertPersistentEncounter(tx,access,user,'wild',discovery.seed,
    base=>generateAdventureBattle(base,discovery.template,gameData(),discovery.seed,access.campaign.dmMode==='automated'),
    {id:link.id,runId:visit.run_id,visitId:visit.visit_id,title:discovery.template.title});
  await tx.execute(sql`update adventure_encounter_links set status='linked',encounter_id=${battle.id} where id=${id}`);
  return {kind:'encounter-prepared',detail:{linkId:id,encounterId:battle.id,title:discovery.template.title},
    result:{linkId:id,encounterId:battle.id}};
}

export async function declineOccurrence(tx:AdventureTx,visit:EncounterOrigin,id:string){
  const link=await readOccurrence(tx,visit,id);
  const discovery=requireDiscovery(link);
  if(link.status==='linked'&&link.encounter_id){
    const [row]=await tx.select({status:campaignEncounters.status,archivedAt:campaignEncounters.archivedAt}).from(campaignEncounters)
      .where(and(eq(campaignEncounters.id,link.encounter_id),eq(campaignEncounters.campaignId,visit.campaign_id))).for('update');
    if(row?.status!=='setup'||!row.archivedAt)throw new ApiError(409,'Only an archived preparation can be released.');
  }else if(link.status!=='discovered')throw new ApiError(409,'This occurrence has already been handled.');
  await tx.execute(sql`update adventure_encounter_links set status='declined' where id=${id}`);
  return {kind:'encounter-declined',detail:{linkId:id,message:'The party passed by '+discovery.template.title+'.'}};
}

export async function settleOccurrence(tx:AdventureTx,visit:EncounterOrigin,id:string,version:number){
  const link=await readOccurrence(tx,visit,id);
  const discovery=requireDiscovery(link);
  if(link.status!=='linked'||!link.encounter_id)throw new ApiError(409,'The encounter is not awaiting a result.');
  const [row]=await tx.select().from(campaignEncounters)
    .where(and(eq(campaignEncounters.id,link.encounter_id),eq(campaignEncounters.campaignId,visit.campaign_id))).for('update');
  if(!row||row.version!==version||row.status!=='completed')throw new ApiError(409,'The saved result is unavailable or has changed.');
  const battle=readEncounter(row);
  if(!isV2Combat(battle)||!battle.result)throw new ApiError(409,'Unsupported linked battle result.');
  const result=battle.result;
  const outcome:AdventureBattleOutcome=result.kind==='terminated'?(battle.initiative.length?'terminated':'cancelled'):
    result.kind==='draw'?'draw':result.winner==='side-0'?'victory':'defeat';
  const consequences=outcome==='victory'?discovery.template.victory:undefined;
  let objective:string|undefined;
  if(consequences?.objective){
    const {rows:[goal]}=await tx.execute<{depends_on:string[]}>(sql`select goal.depends_on from adventure_objective_progress progress
      join adventure_objectives goal on goal.definition_id=progress.definition_id and goal.key=progress.objective_key
      where progress.run_id=${visit.run_id} and progress.objective_key=${consequences.objective} and progress.status='open'`);
    const {rows:[unmet]}=goal?await tx.execute(sql`select 1 from unnest(${sql.param(goal.depends_on)}::text[]) dependency(key)
      where not exists(select 1 from adventure_objective_progress progress where progress.run_id=${visit.run_id}
        and progress.objective_key=dependency.key and progress.status='completed') limit 1`):{rows:[]};
    if(goal&&!unmet){
    const saved=await tx.execute(sql`update adventure_objective_progress set status='completed'
      where run_id=${visit.run_id} and objective_key=${consequences.objective} and status='open' returning objective_key`);
    if(saved.rows.length)objective=consequences.objective;
    }
  }
  const summaries:Record<AdventureBattleOutcome,string>={
    victory:'The party won the encounter.',defeat:'The party lost the encounter.',draw:'The encounter ended in a draw.',
    cancelled:'The party cancelled the preparation.',terminated:'The encounter ended early.',
  };
  const message=consequences?.message??summaries[outcome];
  await tx.execute(sql`update adventure_encounter_links set status='settled' where id=${id}`);
  return {kind:'encounter-settled',detail:{linkId:id,encounterId:row.id,encounterVersion:version,runId:visit.run_id,
    visitId:visit.visit_id,sceneKey:visit.scene_key,title:discovery.template.title,outcome,objective,message,
    sceneNarrative:discovery.template.aftermath?.[outcome]},
    result:{linkId:id,encounterId:row.id,outcome}};
}
