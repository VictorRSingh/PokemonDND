import {and,eq,sql} from 'drizzle-orm';
import {db} from '@/db';
import {adventureRuns,adventureVisits,adventureWorldPresence,campaignProgress} from '@/db/schema/adventures';
import {campaignCharacters,campaignMembers,campaignPokemon} from '@/db/schema/campaigns';
import {ApiError} from '@/lib/game-api';
import {maps,startPoint,type Area,type Location} from '@/lib/bellwater-maps';
import {mapTile,blocked} from '@/lib/world-map';
import {requireCampaignMember,campaignPermissions} from './campaign-permissions';
import {readProgress,type AdventureTx} from './adventure-store';
import type {WorldPresenceCommand} from '@/lib/world-presence-input';
import {eligibleWorldPokemon} from '@/lib/world-roster';

const STALE_SECONDS=12, MIN_STEP_MS=150;
const offsets={up:{x:0,y:-1},down:{x:0,y:1},left:{x:-1,y:0},right:{x:1,y:0}} as const;
type PresenceRow={memberId:string;trainerId:string;pokemonId:string;area:Area;x:number;y:number;sequence:number;movedAt:Date;memberName:string;pokemonName:string;number:number};
async function scope(tx:AdventureTx, user:string, id:string){
  await tx.execute(sql`select id from campaigns where id=${id} for share`);
  const access=await requireCampaignMember(user,id,tx);
  if(access.campaign.playMode!=='multiplayer'||access.campaign.status!=='active'||!campaignPermissions(access).player)throw new ApiError(403,'Active multiplayer player access is required.');
  const progress=await readProgress(tx,id);
  if(!progress.run_id||!progress.visit_id)throw new ApiError(409,'Start an active Bellwater adventure before exploring together.');
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${id},1))`);
  const {rows:[run]}=await tx.execute<{status:string;source:string;title:string}>(sql`select run.status,region.source,definition.title
    from adventure_runs run join adventure_definitions definition on definition.id=run.definition_id
    join adventure_regions region on region.id=definition.region_id
    join adventure_visits visit on visit.run_id=run.id and visit.id=${progress.visit_id}
    where run.id=${progress.run_id} and run.campaign_id=${id}`);
  if(!run||run.status!=='running'||run.source!=='bellwater'||!['The Lamps of Bellwater','The Bellwater Tower Encounter','Bellwater: Marsh Expedition'].includes(run.title))throw new ApiError(409,'This run has no supported multiplayer overworld.');
  const {rows:[visit]}=await tx.execute<{location:string;state:string}>(sql`select scene.location_key as location,
    case when campaign.status='active' then 'active' else campaign.status end as state
    from adventure_visits v join adventure_scenes scene on scene.definition_id=v.definition_id and scene.key=v.scene_key
    join campaigns campaign on campaign.id=${id} where v.run_id=${progress.run_id} and v.id=${progress.visit_id}`);
  if(!visit||!(['landing','causeway','tower'] as string[]).includes(visit.location))throw new ApiError(409,'This scene has no Bellwater overworld map.');
  const {rows:[pendingEncounter]}=await tx.execute<{pending:boolean}>(sql`select exists(select 1 from adventure_encounter_links
    where campaign_id=${id} and run_id=${progress.run_id} and visit_id=${progress.visit_id} and status in ('discovered','linked')) as pending`);
  if(pendingEncounter.pending)throw new ApiError(409,'Resolve the saved encounter from the adventure screen before exploring.');
  return {access,runId:progress.run_id,visitId:progress.visit_id,location:visit.location as Location};
}
async function ownedPokemon(tx:AdventureTx,memberId:string){
  const [trainer]=await tx.select().from(campaignCharacters).where(eq(campaignCharacters.memberId,memberId));
  if(!trainer)throw new ApiError(409,'Choose a campaign trainer with an eligible Pokemon first.');
  const pokemon=await tx.select().from(campaignPokemon).where(eq(campaignPokemon.characterId,trainer.id));
  const eligible=eligibleWorldPokemon({character:trainer,pokemon});
  if(!eligible.length)throw new ApiError(409,'A healthy owned Pokemon is required to explore.');
  return {trainer,pokemon,chosen:eligible[0]};
}
async function readRows(tx:AdventureTx,visitId:string):Promise<PresenceRow[]>{
  const {rows}=await tx.execute<PresenceRow>(sql`select presence.member_id as "memberId",presence.trainer_id as "trainerId",presence.pokemon_id as "pokemonId",
    presence.area,presence.x,presence.y,presence.sequence,presence.moved_at as "movedAt",coalesce(users.name,'Player') as "memberName",
    coalesce(nullif(pokemon.data->>'given_name',''),pokemon.name) as "pokemonName",pokemon.number
    from adventure_world_presence presence join campaign_members member on member.id=presence.member_id
    join users on users.id=member.user_id join campaign_pokemon pokemon on pokemon.id=presence.pokemon_id
    where presence.visit_id=${visitId} and presence.seen_at>now()-(${STALE_SECONDS}*interval '1 second')`);
  return rows;
}
function dto(row:PresenceRow,own:boolean){return {memberId:row.memberId,player:row.memberName,pokemonId:row.pokemonId,pokemon:row.pokemonName,number:row.number,area:row.area,x:row.x,y:row.y,sequence:row.sequence,own};}
export function readWorldPresence(id:string,user:string,requestedPokemon?:string){return db.transaction(async tx=>{
  const s=await scope(tx,user,id);
  await tx.execute(sql`delete from adventure_world_presence where campaign_id=${id} and seen_at<=now()-(${STALE_SECONDS}*interval '1 second')`);
  const owned=await ownedPokemon(tx,s.access.membership.id),requested=owned.pokemon.find(p=>p.id===requestedPokemon&&eligibleWorldPokemon({character:owned.trainer,pokemon:[p]}).length>0),chosen=requested?.id??owned.chosen.id;
  const current=await tx.select().from(adventureWorldPresence).where(and(eq(adventureWorldPresence.visitId,s.visitId),eq(adventureWorldPresence.memberId,s.access.membership.id)));
  let self:typeof current[number]|undefined=current[0];
  if(self&&(self.runId!==s.runId||!(self.area in maps)))self=undefined;
  if(!self){
    const point=startPoint[s.location];
    const nearby=[point,...[[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,y])=>({x:point.x+x,y:point.y+y}))];
    const occupied=await tx.execute(sql`select area,x,y from adventure_world_presence where visit_id=${s.visitId} and seen_at>now()-(${STALE_SECONDS}*interval '1 second')`);
    const spawn=nearby.find(candidate=>candidate.x>=0&&candidate.y>=0&&candidate.x<28&&candidate.y<18&&!blocked(mapTile(maps[s.location],candidate.x,candidate.y))&&!occupied.rows.some(row=>row.area===s.location&&row.x===candidate.x&&row.y===candidate.y));
    if(!spawn)throw new ApiError(409,'There is no free tile at the current Bellwater spawn.');
    await tx.insert(adventureWorldPresence).values({campaignId:id,runId:s.runId,visitId:s.visitId,memberId:s.access.membership.id,trainerId:owned.trainer.id,pokemonId:chosen,area:s.location,x:spawn.x,y:spawn.y});
  }else await tx.execute(sql`update adventure_world_presence set seen_at=now(),pokemon_id=${chosen},trainer_id=${owned.trainer.id}
    where visit_id=${s.visitId} and member_id=${s.access.membership.id}`);
  const rows=await readRows(tx,s.visitId),mine=rows.find(row=>row.memberId===s.access.membership.id);
  if(!mine)throw new ApiError(409,'Presence could not be established. Refresh and rejoin.');
  return {runId:s.runId,visitId:s.visitId,intervalMs:1000,expiresAfterSeconds:STALE_SECONDS,self:dto(mine,true),players:rows.map(row=>dto(row,row.memberId===mine.memberId))};
});}
export function moveWorldPresence(id:string,user:string,command:WorldPresenceCommand){return db.transaction(async tx=>{
  const s=await scope(tx,user,id),memberId=s.access.membership.id;
  if(command.kind==='leave'){
    await tx.delete(adventureWorldPresence).where(and(eq(adventureWorldPresence.campaignId,id),eq(adventureWorldPresence.runId,s.runId),eq(adventureWorldPresence.visitId,s.visitId),eq(adventureWorldPresence.memberId,memberId)));
    return {left:true,runId:s.runId,visitId:s.visitId};
  }
  const owned=await ownedPokemon(tx,memberId);
  const currentRows=await tx.select().from(adventureWorldPresence).where(and(eq(adventureWorldPresence.visitId,s.visitId),eq(adventureWorldPresence.memberId,memberId)));
  const current=currentRows[0];
  if(!current||current.runId!==s.runId||!owned.pokemon.some(p=>p.id===current.pokemonId&&eligibleWorldPokemon({character:owned.trainer,pokemon:[p]}).length))throw new ApiError(409,'Your exploration presence expired. Refresh to rejoin.');
  const {rows:[fresh]}=await tx.execute<{active:boolean;rateReady:boolean}>(sql`select seen_at>now()-(${STALE_SECONDS}*interval '1 second') as active,
    moved_at<=now()-(${MIN_STEP_MS}*interval '1 millisecond') as "rateReady" from adventure_world_presence
    where visit_id=${s.visitId} and member_id=${memberId}`);
  if(!fresh?.active)throw new ApiError(409,'Your exploration presence expired. Refresh to rejoin.');
  if(command.sequence!==current.sequence+1)throw new ApiError(409,'Movement is out of sequence. Refresh your presence.');
  const area=current.area as Area,map=maps[area];if(!map||(area!==s.location&&area!=='clinic'&&area!=='market'))throw new ApiError(409,'Your area is no longer part of this visit.');
  if(command.kind==='door'){
    if(!fresh.rateReady)throw new ApiError(429,'Movement is arriving too quickly.');
    const marker=map.markers.find((item):item is Extract<typeof item,{kind:'door'}>=>item.kind==='door'&&item.key===command.key);
    if(!marker||Math.abs(marker.at.x-current.x)+Math.abs(marker.at.y-current.y)>1)throw new ApiError(409,'That doorway is not within reach.');
    const target=marker.target as Area,point=marker.arrival;
    const occupied=await tx.execute(sql`select 1 from adventure_world_presence where visit_id=${s.visitId} and area=${target} and x=${point.x} and y=${point.y}
      and member_id<>${memberId} and seen_at>now()-(${STALE_SECONDS}*interval '1 second') limit 1`);
    if(occupied.rows.length)throw new ApiError(409,'Another Pokemon occupies the doorway arrival tile.');
    await tx.execute(sql`update adventure_world_presence set area=${target},x=${point.x},y=${point.y},sequence=${command.sequence},moved_at=now(),seen_at=now()
      where visit_id=${s.visitId} and member_id=${memberId} and sequence=${current.sequence}`);
  }else{
    if(!fresh.rateReady)throw new ApiError(429,'Movement is arriving too quickly.');
    const d=offsets[command.direction],point={x:current.x+d.x,y:current.y+d.y};
    if(point.x<0||point.y<0||point.x>=28||point.y>=18||blocked(mapTile(map,point.x,point.y)))throw new ApiError(409,'That tile cannot be crossed.');
    const occupied=await tx.execute(sql`select 1 from adventure_world_presence where visit_id=${s.visitId} and area=${area} and x=${point.x} and y=${point.y}
      and member_id<>${memberId} and seen_at>now()-(${STALE_SECONDS}*interval '1 second') limit 1`);
    if(occupied.rows.length)throw new ApiError(409,'Another Pokemon occupies that tile.');
    const moved=await tx.execute(sql`update adventure_world_presence set x=${point.x},y=${point.y},sequence=${command.sequence},moved_at=now(),seen_at=now()
      where visit_id=${s.visitId} and member_id=${memberId} and sequence=${current.sequence} returning member_id`);
    if(!moved.rows.length)throw new ApiError(409,'Movement changed on another device. Refresh your presence.');
  }
  const rows=await readRows(tx,s.visitId),mine=rows.find(row=>row.memberId===memberId)!;
  return {runId:s.runId,visitId:s.visitId,intervalMs:1000,expiresAfterSeconds:STALE_SECONDS,self:dto(mine,true),players:rows.map(row=>dto(row,row.memberId===memberId))};
});}
