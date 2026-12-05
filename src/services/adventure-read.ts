import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaignEncounters } from '@/db/schema/campaigns';
import { encounteredChoices, readOccurrence } from './adventure-encounters';
import {encounterSpecies} from '@/engine/core/adventure-encounter';
import {gameData} from './game-data';
import type { SceneEntry } from '@/engine/core/adventure';
import { defaultTrainerSkillProfile, trainerSkillModifier, trainerSkillProfileInput, type TrainerSkillModifier } from '@/engine/core/trainer-skill';
import { projectRegionMap } from '@/engine/core/region-map';
import { listAdventureTrainers } from './adventure-trainers';
import { multiplayerStartChecks } from '@/engine/core/multiplayer';
import { v2Readiness } from '@/engine/core/v2/views';
import { savedBattleHref } from '@/lib/campaign-adventure';
import type { AdventureView, ContinueAdventure } from '@/lib/adventure-view';
import { campaignPermissions, requireCampaignMember, type CampaignAccess } from './campaign-permissions';
import { campaignStartState } from './campaign-start';
import { isV2Combat, readEncounter } from './encounter-model';
import { readProgress, type AdventureProgress, type AdventureTx } from './adventure-store';

type World = NonNullable<AdventureView['world']>;
type Cursor = Pick<World,'title'|'region'|'location'|'mode'|'status'|'scene'|'narrative'> & {
  runId:string;visitId:string;regionId:string;locationName:string;definitionId:string;sceneKey:string;entryLocation:string;choices:SceneEntry[];regionSource:string;
};
type Start = Awaited<ReturnType<typeof campaignStartState>>;

async function readCursor(tx:AdventureTx,id:string,progress:AdventureProgress){
  if(!progress.run_id)return null;
  const {rows:[cursor]}=await tx.execute<Cursor>(sql`
    select run.id as "runId",visit.id as "visitId",def.id as "definitionId",def.title,def.mode,run.status,
      region.id as "regionId",region.title as region,region.source as "regionSource",scene.location_key as location,point.name as "locationName",
      scene.title as scene,scene.narrative,scene.choices,scene.key as "sceneKey",entry.location_key as "entryLocation"
    from adventure_runs run join adventure_definitions def on def.id=run.definition_id and def.campaign_id=run.campaign_id
    join adventure_regions region on region.id=def.region_id and region.campaign_id=run.campaign_id
    join adventure_visits visit on visit.run_id=run.id and visit.id=${progress.visit_id}
    join adventure_scenes scene on scene.definition_id=def.id and scene.key=visit.scene_key
    join adventure_locations point on point.region_id=region.id and point.key=scene.location_key
    join adventure_scenes entry on entry.definition_id=def.id and entry.key=def.entry_scene
    where run.campaign_id=${id} and run.id=${progress.run_id}
  `);
  return cursor??null;
}

async function resolveContinue(tx:AdventureTx,access:CampaignAccess,progress:AdventureProgress,start:Start,cursor:Cursor|null,page:number):Promise<ContinueAdventure>{
  const {campaign}=access;
  const id=campaign.id;
  const permissions=campaignPermissions(access);
  const manager=permissions.owner||permissions.dm;
  const link=cursor?await readOccurrence(tx,{campaign_id:id,run_id:cursor.runId,visit_id:cursor.visitId}):undefined;
  const allowed=manager||permissions.player;
  const encounter=link?.discovery&&allowed?{id:link.id,title:link.discovery.template.title,trigger:link.discovery.trigger,
    encounterId:link.encounter_id??undefined,
    ...(link.status==='discovered'&&link.discovery.trigger==='wild'&&access.campaign.dmMode==='automated'?{opponents:encounterSpecies(link.discovery.template,link.discovery.seed).flatMap(key=>{const species=gameData().getSpecies(key);return species?[{name:species.name,number:species.number,level:species.baseLevel}]:[]})}:{})}:undefined;
  const response={campaignId:id,revision:progress.revision,encounter,
      ...(cursor&&{context:{title:cursor.title,location:cursor.locationName}}),capabilities:{manager,owner:permissions.owner,player:permissions.player}};
  const base='/campaigns/'+encodeURIComponent(id);
  const adventure={kind:'adventure',href:base+'/adventure'} as const;
  const recovery=(reason:string):ContinueAdventure=>({...response,state:'recovery',target:adventure,recovery:reason});
  if(campaign.status==='paused')return {...response,state:'paused',target:adventure};
  if(campaign.status!=='active')return {...response,state:'closed',target:adventure};
  if(start==='review')return recovery('The owner must resolve legacy start evidence.');
  if(progress.run_id&&!cursor)return recovery('The saved adventure position is unavailable.');
  if(cursor?.status==='completed'||cursor?.status==='ended')return {...response,state:'completed',target:adventure};
  if(cursor){
    if(link?.status==='discovered')return {...response,state:'discovered',target:adventure,
      ...(encounter&&{encounter:{...encounter,canPrepare:campaign.playMode!=='multiplayer'||manager,canDecline:manager}})};
    if(link){
      if(!manager&&!permissions.player)return recovery('Battle access requires a player or manager role.');
      const [row]=await tx.select().from(campaignEncounters).where(and(eq(campaignEncounters.campaignId,id),eq(campaignEncounters.id,link.encounter_id!)));
      if(!row)return recovery('The linked saved encounter is unavailable.');
      if(row.archivedAt&&row.status!=='completed')return {...recovery('The linked preparation was archived.'),
        ...(encounter&&{encounter:{...encounter,canDecline:manager&&row.status==='setup'}})};
      try{
        const snapshot=readEncounter(row);
        if(campaign.playMode==='multiplayer'&&!row.lobby&&row.status!=='completed')return recovery('This saved battle has no multiplayer preparation record.');
        const target={kind:'battle',href:savedBattleHref(id,row.id)} as const;
        if(row.status==='completed')return {...response,state:'results',
          ...(encounter&&{encounter:{...encounter,version:row.version,canSettle:isV2Combat(snapshot)&&(campaign.playMode!=='multiplayer'||manager)}}),target:{kind:'results',href:base+'/encounters/'+row.id+'/results'}};
        if(row.status==='active'||row.status==='paused')return {...response,state:row.status==='active'?'battle':'battle-paused',target};
        const ready=row.lobby && (isV2Combat(snapshot)?v2Readiness(snapshot,row.lobby.ready):multiplayerStartChecks(snapshot,row.lobby));
        return {...response,state:ready&&ready.total>0?'readiness':'preparation',target};
      }catch{return recovery('The linked encounter has an unsupported saved state.');}
    }
    return {...response,state:cursor.choices.length?'scene':'exploration',target:adventure};
  }
  if(!manager&&!permissions.player)return {...response,state:start==='pre-game'?'draft':'legacy',target:adventure};
  const rows=await tx.select().from(campaignEncounters)
    .where(and(eq(campaignEncounters.campaignId,id),isNull(campaignEncounters.archivedAt),inArray(campaignEncounters.status,['setup','active','paused'])))
    .orderBy(asc(campaignEncounters.createdAt),asc(campaignEncounters.id)).limit(21).offset(page*20);
  const battles=rows.slice(0,20).flatMap(row=>{
    try {
      readEncounter(row);
      if(campaign.playMode==='multiplayer'&&!row.lobby)return [];
      return [{id:row.id,status:row.status,href:savedBattleHref(id,row.id)}];
    }catch{return [];}
  });
  if(rows.length&&!battles.length&&rows.length<=20)return recovery('Open Battle encounters to inspect the available saved records.');
  if(page===0&&rows.length===1&&battles.length===1){
    const [battle]=battles;
    const [row]=rows;
    const ready=row.status==='setup'&&row.lobby&&Object.values(row.lobby.ready).some(Boolean);
    const state=row.status==='active'?'battle':row.status==='paused'?'battle-paused':ready?'readiness':'preparation';
    return {...response,state,target:{kind:'battle',href:battle.href},battles};
  }
  return {...response,state:rows.length>1||page>0?'choose-battle':start==='pre-game'?'draft':'legacy',target:adventure,battles};
}

async function readWorld(tx:AdventureTx,cursor:Cursor,access:CampaignAccess,profile:unknown):Promise<World>{
  const permissions=campaignPermissions(access);
  const manager=permissions.owner||permissions.dm;
  const {rows:locations}=await tx.execute<World['locations'][number]>(sql`
    with visited as (select scene.location_key from adventure_visits visit join adventure_scenes scene
      on scene.definition_id=visit.definition_id and scene.key=visit.scene_key where visit.run_id=${cursor.runId})
    select location.key,location.name,location.description,exists(select 1 from visited where location_key=location.key) as visited
    from adventure_locations location where location.region_id=${cursor.regionId}
    order by location.name,location.key
  `);
  const {rows:edges}=await tx.execute<World['connections'][number]>(sql`
    select key,origin,destination from adventure_connections where region_id=${cursor.regionId} order by key
  `);
  const map=projectRegionMap(cursor.entryLocation,cursor.location,locations,edges);
  const known=new Set(map.nodes.filter(node=>node.state!=='undiscovered').map(node=>node.id));
  const connections=edges.filter(edge=>known.has(edge.origin)&&known.has(edge.destination));
  const {rows:objectives}=await tx.execute<World['objectives'][number]>(sql`
    select goal.key,goal.title,goal.required,goal.depends_on as "dependsOn",progress.status
    from adventure_objective_progress progress join adventure_objectives goal
      on goal.definition_id=progress.definition_id and goal.key=progress.objective_key
    where progress.run_id=${cursor.runId} order by goal.title,goal.key
  `);
  type Request = Omit<World['requests'][number],'label'> & {payload:{text?:string;choiceId?:string;connectionId?:string;check?:TrainerSkillModifier}};
  const {rows:requests}=await tx.execute<Request>(sql`
    select req.id,req.kind,req.status,req.payload,req.outcome,trainer.name as trainer,(req.member_id=${access.membership.id}) as own
    from adventure_requests req join campaign_characters trainer on trainer.id=req.trainer_id
    where req.run_id=${cursor.runId} and (req.visit_id=${cursor.visitId} or (
        req.kind in ('skill','choice') and req.status='accepted' and exists (select 1 from adventure_visits seen
          where seen.id=req.visit_id and seen.run_id=req.run_id and seen.scene_key=${cursor.sceneKey})))
      and (${manager} or req.member_id=${access.membership.id})
    order by (req.status='pending') desc, (req.member_id=${access.membership.id}) desc,
      (req.kind in ('skill','choice') and req.status='accepted') desc, req.id limit 120
  `);
  const {choices,definitionId:_,regionId:__,locationName:___,entryLocation:____,sceneKey:_____,regionSource,...visible}=cursor;
  const stats=profile==null?defaultTrainerSkillProfile:trainerSkillProfileInput.safeParse(profile).data;
  const ending=cursor.status==='running'?undefined:(await tx.execute<{message:string}>(sql`
    select detail->>'message' as message from adventure_events where campaign_id=${access.campaign.id}
      and detail->>'runId'=${cursor.runId} and (kind in ('adventure-finished','adventure-ended')
        or (kind='choice-resolved' and detail->>'completed'='true'))
      order by revision desc limit 1
  `)).rows[0]?.message;
  const spent=choices.some(choice=>choice.kind==='encounter')?
    await encounteredChoices(tx,access.campaign.id,cursor.runId,cursor.sceneKey):new Set<string>();
  const {rows:[lastEncounter]}=await tx.execute<{message:string}>(sql`
    select detail->>'message' as message from adventure_events where campaign_id=${access.campaign.id}
      and kind='encounter-settled' and detail->>'visitId'=${cursor.visitId}
      order by revision desc limit 1
  `);
  const {rows:[aftermath]}=await tx.execute<{narrative:string}>(sql`
    select detail->>'sceneNarrative' as narrative from adventure_events where campaign_id=${access.campaign.id}
      and kind='encounter-settled' and detail->>'runId'=${cursor.runId}
      and detail->>'sceneKey'=${cursor.sceneKey} and detail->>'sceneNarrative' is not null
      order by revision desc limit 1
  `);
  return {...visible,...(regionSource==='bellwater'&&['The Lamps of Bellwater','The Bellwater Tower Encounter','Bellwater: Marsh Expedition'].includes(cursor.title)?{mapProfile:'bellwater-v1' as const}:{}),narrative:aftermath?.narrative??visible.narrative,map,conclusion:ending,lastEncounter,
    encounterChoices:choices.flatMap(choice=>choice.kind==='encounter'&&choice.trigger!=='random'
      && !spent.has(choice.key) && (manager||permissions.player) && (choice.trigger!=='wild'||permissions.createEncounter)
      && (choice.requires??[]).every(key=>objectives.some(goal=>goal.key===key&&goal.status==='completed'))
      ?[{key:choice.key,label:choice.label,dialogue:choice.dialogue??[]}]:[]),
    actions:choices.flatMap(choice=>{
      if(choice.kind==='encounter')return [];
      if(!(choice.requires??[]).every(key=>objectives.some(goal=>goal.key===key&&goal.status==='completed')))return [];
      const request=requests.find(item=>item.own&&item.kind===choice.kind&&item.payload.choiceId===choice.key
        && (item.status==='pending'||item.status==='accepted'));
      const attempt=request?.status==='pending'?'pending' as const:request?'accepted' as const:undefined;
      const action={key:choice.key,label:choice.label,kind:choice.kind,dialogue:choice.dialogue??[],attempt};
      if(choice.kind!=='skill')return [action];
      return [{...action,skill:choice.skill,dc:manager||!choice.hideDC?choice.dc:undefined,
        check:request?.payload.check??(stats?trainerSkillModifier(stats,choice.skill,choice.ability):undefined)}];
    }),
    locations:locations.filter(location=>known.has(location.key)),connections,objectives,
    requests:requests.map(({payload,...request})=>{
      const choice=choices.find(item=>item.key===payload.choiceId);
      const outcome=!manager&&choice?.kind==='skill'&&choice.hideDC&&request.outcome
        ?{...request.outcome,dc:undefined}:request.outcome;
      return {...request,outcome,check:payload.check,choiceId:payload.choiceId,label:payload.text??choice?.label
        ?? locations.find(location=>location.key===connections.find(edge=>edge.key===payload.connectionId)?.destination)?.name
        ?? 'Scene action'};
    }),
  };
}

export function continueAdventure(id:string,user:string,page=0){
  return db.transaction(async tx=>{
    const access=await requireCampaignMember(user,id,tx);
    const progress=await readProgress(tx,id);
    const start=await campaignStartState(tx,access.campaign);
    const cursor=await readCursor(tx,id,progress);
    return resolveContinue(tx,access,progress,start,cursor,page);
  },{isolationLevel:'repeatable read',accessMode:'read only'});
}

const messages:Record<string,string>={
  'adventure-begun':'The party began an adventure.',
  'campaign-started':'The campaign began with a saved battle.',
  'campaign-pause':'The campaign paused.',
  'campaign-resume':'The campaign resumed.',
  'campaign-complete':'The campaign completed.',
  'campaign-archive':'The campaign was archived.',
};
type JournalDetail = {title?:string;discovery?:{template:{title:string}};message?:string;choice?:string;trainerName?:string;skill?:string;
  die?:number;modifier?:number;total?:number;dc?:number;success?:boolean;hideDC?:boolean};

function journalMessage(kind:string,detail:JournalDetail,manager:boolean){
  if(kind==='shop-purchase'||kind==='shop-sale'||kind==='medicine-used')return detail.message??'Purchased supplies.';
  if(kind==='party-healed')return detail.message??'The party visited the healing centre.';
  if(kind==='adventure-begun'&&detail.title)return 'The party began '+detail.title+'.';
  if(kind==='party-travelled'&&detail.title)return 'The party travelled to '+detail.title+'.'+
    (detail.discovery?' The party discovered '+detail.discovery.template.title+'.':'');
  if(kind==='encounter-discovered'&&detail.discovery)return 'The party discovered '+detail.discovery.template.title+'.';
  if(kind==='encounter-prepared'&&detail.title)return 'The party prepared for '+detail.title+'.';
  if(kind==='skill-resolved'&&detail.die!==undefined&&detail.modifier!==undefined){
    const total=detail.total??detail.die+detail.modifier;
    const difficulty=(manager||!detail.hideDC)&&detail.dc!==undefined?' vs DC '+detail.dc:'';
    const subject=detail.trainerName??'A trainer';
    const modifier=(detail.modifier>=0?' + ':' − ')+Math.abs(detail.modifier);
    return subject+' '+(detail.success?'passed':'failed')+' '+(detail.skill??'a skill check')+
      ' (d20 '+detail.die+modifier+' = '+total+difficulty+').'+(detail.message?' '+detail.message:'');
  }
  return detail.message??messages[kind]??'Adventure updated.';
}

export function getAdventure(id:string,user:string,afterEvent?:number):Promise<AdventureView>{
  return db.transaction(async tx=>{
    const access=await requireCampaignMember(user,id,tx);
    const {campaign,membership}=access;
    const progress=await readProgress(tx,id);
    const startState=await campaignStartState(tx,campaign);
    const cursor=await readCursor(tx,id,progress);
    const next=await resolveContinue(tx,access,progress,startState,cursor,0);
    const {rows:[trainer]}=await tx.execute<{skill_profile:unknown}>(sql`select skill_profile from campaign_characters where member_id=${membership.id}`);
    const trainerProfiles=next.capabilities.manager?(await listAdventureTrainers(tx,id)).map(row=>({
      ...row,profile:trainerSkillProfileInput.safeParse(row.profile).data??null,
    })):undefined;
    const definitions=next.capabilities.manager?(await tx.execute<AdventureView['definitions'][number]>(sql`
      select def.id,def.title,def.mode,chapter.title as chapter,def.chapter_id
      from adventure_definitions def left join adventure_chapters chapter on def.chapter_id=chapter.id and def.campaign_id=chapter.campaign_id
      where def.campaign_id=${id} order by def.title,def.id
    `)).rows:[];
    const {rows:journal}=await tx.execute<Omit<AdventureView['journal'][number],'message'>&{detail:JournalDetail}>(sql`
      select revision,kind,created_at as "createdAt",detail
      from adventure_events where campaign_id=${id}
        and kind not in ('lobby-configured','lobby-ready','lobby-unready','adventure-published','trainer-profile-recorded','legacy-start-reconciled','narrative-requested','travel-requested','skill-requested','choice-requested','request-rejected','request-withdrawn')
        and (${afterEvent??null}::integer is null or revision>${afterEvent??null})
      order by revision ${afterEvent===undefined?sql`desc`:sql`asc`},ordinal limit 100
    `);
    return {next,campaign:{name:campaign.name,status:campaign.status,startedAt:campaign.startedAt?.toISOString()??null,
      startState,dmMode:campaign.dmMode,playMode:campaign.playMode,...(campaign.settings.storyVersion?{storyVersion:campaign.settings.storyVersion}:{})},trainer:Boolean(trainer),trainerProfiles,
      definitions,world:cursor?await readWorld(tx,cursor,access,trainer?.skill_profile):null,
      journal:journal.map(({detail,...event})=>({...event,message:journalMessage(event.kind,detail,next.capabilities.manager)}))};
  },{isolationLevel:'repeatable read',accessMode:'read only'});
}
