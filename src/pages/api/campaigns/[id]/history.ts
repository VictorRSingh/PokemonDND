import {and,desc,eq,inArray,sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '@/db';
import {campaignEncounterHistory as history,campaignEncounters as encounters,campaignEncounterEvents as events} from '@/db/schema/campaigns';
import {gameApi,ApiError} from '@/lib/game-api';
import type { AdventureBattleOrigin } from '@/lib/adventure-view';
import {idInput} from '@/lib/game-validation';
import {campaignPermissions,requireCampaignMember} from '@/services/campaign-permissions';
import {eventDetail} from '@/lib/battle-results';
import {gameData} from '@/services/game-data';
import {visibleEncounter} from '@/services/encounter-model';

const query=z.object({entry:idInput.optional(),page:z.coerce.number().int().min(0).max(100000).optional(),q:z.string().trim().max(120).optional(),filter:z.enum(['all','victory','defeat','draw','terminated','unknown','captures']).optional(),oldest:z.enum(['1']).optional()});
const PAGE_SIZE=20;
export default gameApi(['GET'],async(req,res,userId)=>{
 const id=idInput.parse(req.query.id);
 const access=await requireCampaignMember(userId,id);
 const options=query.parse(req.query);
 if(options.entry){
  const [row]=await db.select().from(encounters).where(and(eq(encounters.campaignId,id),eq(encounters.id,options.entry)));
  const [entry]=await db.select({id:history.id,source:history.source,summary:history.summary,createdAt:history.createdAt}).from(history).where(and(eq(history.campaignId,id),eq(history.id,options.entry)));
  const view=row?visibleEncounter(row):null;
  const v2=view&&'modelVersion' in view.state&&view.state.modelVersion===2;
  if(row&&row.status!=='completed')throw new ApiError(409,'This encounter is still in progress.');
  if(!entry&&!row)throw new ApiError(404,'Encounter not found');
  const records=row?await db.select({version:events.version,kind:events.kind,details:events.details}).from(events).where(eq(events.encounterId,row.id)).orderBy(events.version):[];
  const created=records.find(event=>event.kind==='created'&&event.version===0)?.details as {adventure?:AdventureBattleOrigin}|null|undefined;
  const trainerOwners=Object.fromEntries((row?.state.combatants??[])
   .filter(actor=>actor.kind==='trainer'&&row?.lobby?.owners[actor.id])
   .map(actor=>[actor.id,row!.lobby!.owners[actor.id]]));
  res.status(200).json({capabilities:campaignPermissions(access),trainerOwners,adventure:created?.adventure,campaignName:access.campaign.name,entry:entry??null,state:view?.state??null,events:records.map(record=>{
   const {message,rolls,command,capture,caughtPokemonId,rewards,moneyReward,attackBreakdown}=eventDetail(record.details);
   const entries=v2&&record.details&&typeof record.details==='object'&&'entries' in record.details?record.details.entries:undefined;
   return {...record,details:{message,rolls,entries,attackBreakdown,command:command?.actorId?{actorId:command.actorId}:undefined,
    ...(capture&&record.kind==='capture'?{capture:{targetId:capture.targetId,success:capture.success,dc:capture.dc,total:capture.total},caughtPokemonId}:{}),
    ...(Number.isSafeInteger(moneyReward)&&moneyReward!>0?{moneyReward}:{}),...(Array.isArray(rewards)?{rewards:rewards.map(r=>({pokemonId:r.pokemonId,name:r.name,xp:r.xp,before:r.before,after:r.after}))}:{})}};
  }),createdAt:row?.createdAt,completedAt:row?.updatedAt});
  return;
 }
 if(options.page===undefined){
  res.status(200).json(await db.select().from(history).where(eq(history.campaignId,id)).orderBy(desc(history.createdAt)).limit(50));
  return;
 }
 const resultKind=sql<string>`${history.summary}->'result'->>'kind'`;
 const winner=sql<string>`${history.summary}->'result'->>'winner'`;
 const category=sql<string>`case when ${resultKind}='victory' and ${winner}='side-0' then 'victory' when ${resultKind}='victory' and ${winner}='side-1' then 'defeat' when ${resultKind} in ('draw','terminated') then ${resultKind} else 'unknown' end`;
 const completion=sql`coalesce(${encounters.updatedAt},${history.createdAt})`;
 const kind=sql<string|null>`${encounters.state}->>'kind'`;
 const title=sql<string|null>`(select ev.details->'adventure'->>'title' from campaign_encounter_events ev where ev.encounter_id=${encounters.id} and ev.kind='created' and ev.version=0 limit 1)`;
 const xp=sql<number>`coalesce((select sum((r->>'xp')::numeric) from campaign_encounter_events ev cross join lateral jsonb_array_elements(case when jsonb_typeof(ev.details->'rewards')='array' then ev.details->'rewards' else '[]'::jsonb end) r where ev.encounter_id=${encounters.id} and jsonb_typeof(r->'xp')='number'),0)`.mapWith(Number);
 const captures=sql<number>`(select count(distinct ev.details->'capture'->>'targetId') from campaign_encounter_events ev where ev.encounter_id=${encounters.id} and ev.kind='capture' and ev.details->'capture'->>'success'='true' and jsonb_typeof(ev.details->'caughtPokemonId')='string')`.mapWith(Number);
 const joined=and(eq(encounters.id,history.id),eq(encounters.campaignId,id),eq(encounters.status,'completed'));
 const [totals]=await db.select({completed:sql<number>`count(*)`.mapWith(Number),victory:sql<number>`count(*) filter (where ${category}='victory')`.mapWith(Number),defeat:sql<number>`count(*) filter (where ${category}='defeat')`.mapWith(Number),draw:sql<number>`count(*) filter (where ${category}='draw')`.mapWith(Number),terminated:sql<number>`count(*) filter (where ${category}='terminated')`.mapWith(Number),unknown:sql<number>`count(*) filter (where ${category}='unknown')`.mapWith(Number),xp:sql<number>`coalesce(sum(${xp}),0)`.mapWith(Number),captures:sql<number>`coalesce(sum(${captures}),0)`.mapWith(Number)}).from(history).leftJoin(encounters,joined).where(eq(history.campaignId,id));
 const rows=await db.select({id:history.id,source:history.source,summary:history.summary,createdAt:completion,kind,title,xp,captures,state:encounters.state}).from(history)
  .leftJoin(encounters,and(eq(encounters.id,history.id),eq(encounters.campaignId,id),eq(encounters.status,'completed')))
  .where(and(eq(history.campaignId,id),options.filter==='captures'?sql`${captures}>0`:options.filter&&options.filter!=='all'?sql`${category}=${options.filter}`:undefined,
   options.q?sql`position(lower(${options.q}) in lower(coalesce(${title},'') || ' ' || coalesce(${kind},'encounter record') || ' encounter ' || ${history.id}::text || ' ' || ${category} || ' ' || coalesce((select string_agg(p->>'name',' ') from jsonb_array_elements(case when jsonb_typeof(${history.summary}->'participants')='array' then ${history.summary}->'participants' else '[]'::jsonb end) p),'')))>0`:undefined))
  .orderBy(options.oldest?completion:desc(completion),history.id).limit(PAGE_SIZE+1).offset(options.page*PAGE_SIZE);
 const active=options.page===0?await db.select({id:encounters.id,status:encounters.status,kind:sql<string>`${encounters.state}->>'kind'`}).from(encounters)
  .where(and(eq(encounters.campaignId,id),inArray(encounters.status,['active','paused','setup']))).orderBy(desc(encounters.updatedAt)).limit(10):[];
 res.status(200).json({rows:rows.slice(0,PAGE_SIZE).map(({state,...row})=>({...row,portraits:Object.fromEntries((state?.combatants??[]).flatMap(a=>{if(a.kind!=='pokemon')return [];const species=gameData().getSpecies(a.pokemon.speciesId);return species?[[a.id,species.number]]:[]}))})),totals,hasMore:rows.length>PAGE_SIZE,active,campaignName:access.campaign.name});
});
