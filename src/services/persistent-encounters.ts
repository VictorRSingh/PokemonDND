import {recordCompletion} from './persistent-history';
import {createProgressionContext, encounterProgressionContext, releaseProgressionRoster, finishProgressionHealth} from './encounter-progression';
import { randomUUID, randomBytes } from 'node:crypto';
import { and, count, desc, eq, inArray, isNull, isNotNull,sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaigns, campaignCharacters, campaignMembers, campaignEncounters as encounters, campaignEncounterEvents as events } from '@/db/schema/campaigns';
import { createV2Encounter } from '@/engine/core/v2/snapshot';
import { transitionV2Encounter } from '@/engine/core/v2/combat';
import { v2Readiness } from '@/engine/core/v2/views';
import { resolveCampaignRules } from '@/engine/core/campaign-rules';
import { transitionEncounter, canManageEncounter, type LifecycleAction } from '@/engine/core/persistent-lifecycle';
import type { EncounterKind } from '@/engine/core/types';
import { ApiError } from '@/lib/game-api';
import type { AdventureBattleOrigin } from '@/lib/adventure-view';
import type { V2Encounter } from '@/engine/core/v2/types';
import type { AdventureTx } from './adventure-store';
import { requireCampaignMember, campaignPermissions, type CampaignAccess } from './campaign-permissions';
import { isV2Combat, readEncounter, visibleEncounter as visible, type StoredCombat } from './encounter-model';
type Row = typeof encounters.$inferSelect;
export async function createPersistentEncounter(user:string,campaignId:string,kind:EncounterKind) {
 return db.transaction(async tx=>{
  await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for('update');
  const access=await requireCampaignMember(user,campaignId,tx);
  if(access.campaign.settings.storyVersion)throw new ApiError(403,'Story encounters are discovered in the world. Use standalone encounters for custom battles.');
   if(!campaignPermissions(access).createEncounter) throw new ApiError(403,'Encounter creation permission required');
  return visible(await insertPersistentEncounter(tx,access,user,kind));
 });
}

/** The caller has the campaign lock and has authorized the particular creation path. */
export async function insertPersistentEncounter(tx:AdventureTx,access:CampaignAccess,user:string,kind:EncounterKind,
  seed=randomBytes(4).readUInt32LE(),configure?:(base:V2Encounter)=>V2Encounter,adventure?:AdventureBattleOrigin){
 const {campaign}=access;
 if(campaign.status!=='active')throw new ApiError(409,'Campaign must be active');
 if(campaign.playMode==='solo'){const {rows}=await tx.execute(sql`select 1 from campaign_progress p join adventure_runs r on r.id=p.run_id and r.campaign_id=p.campaign_id where p.campaign_id=${campaign.id} and r.status in ('completed','ended')`);if(rows.length)throw new ApiError(409,'This adventure has ended. Review the battle journal.');}
 const id=randomUUID();
 const base=createV2Encounter(campaign.id,id,kind,seed,resolveCampaignRules(campaign.settings));
 const state=configure?configure(base):base;
 const lobby=campaign.playMode==='multiplayer'?{owners:{},ready:{}}:null;
 const [row]=await tx.insert(encounters).values({id,campaignId:campaign.id,createdBy:user,status:state.status,version:state.version,state,lobby}).returning();
 await tx.insert(events).values({encounterId:id,version:state.version,actorId:user,kind:'created',details:{modelVersion:state.modelVersion,...(adventure&&{adventure})}});
 if (campaign.settings.progressionRevision) await createProgressionContext(tx,row);
 return row;
}
export async function listPersistentEncounters(user:string,campaignId:string) {
 await requireCampaignMember(user,campaignId);
 return (await db.select({id:encounters.id,status:encounters.status,version:encounters.version,createdAt:encounters.createdAt,updatedAt:encounters.updatedAt}).from(encounters).where(and(eq(encounters.campaignId,campaignId),isNull(encounters.archivedAt))).orderBy(desc(encounters.createdAt)).limit(50));
}
export async function getPersistentEncounter(user:string,campaignId:string,id:string,gmPreview=false) {
 const access=await requireCampaignMember(user,campaignId);
 if(gmPreview){const permissions=campaignPermissions(access);if(!permissions.owner&&!permissions.dm)throw new ApiError(403,'GM permission required');}
 const [row]=await db.select().from(encounters).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId)));
 if(!row) throw new ApiError(404,'Encounter not found');
 const query=db.select().from(events).where(eq(events.encounterId,id));
 const log=gmPreview?(await query.orderBy(desc(events.version)).limit(8)).reverse():await query.orderBy(events.version);
 const created=log.find(event=>event.kind==='created'&&event.version===0)?.details as {adventure?:AdventureBattleOrigin}|null|undefined;
 const adventure=created?.adventure;
 return {...visible(row),events:log,...(adventure&&{adventure}),canManage:canManageEncounter(campaignPermissions(access),row.createdBy,user,access.campaign.playMode==='solo')};
}
export async function changePersistentEncounter(user:string,campaignId:string,id:string,action:LifecycleAction,version:number) {
 return db.transaction(async tx=>{
  await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for('update');
  const access=await requireCampaignMember(user,campaignId,tx);
  const [row]=await tx.select().from(encounters).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId))).for('update');
  if(!row) throw new ApiError(404,'Encounter not found');
  const previous=readEncounter(row);
  if(!canManageEncounter(campaignPermissions(access),row.createdBy,user,access.campaign.playMode==='solo')) throw new ApiError(403,'Encounter management permission required');
  if(row.archivedAt) throw new ApiError(409,'This encounter is archived. Restore it before making changes.');
  if(access.campaign.playMode==='multiplayer'&&!row.lobby) throw new ApiError(409,'This encounter has no multiplayer preparation record.');
  if(access.campaign.status!=='active') throw new ApiError(409,'Campaign must be active');
  if(row.version!==version) throw new ApiError(409,'Stale encounter version');
  let state; try {state=isV2Combat(previous)?transitionV2Encounter(previous,action,version):transitionEncounter(previous,action,version);} catch {throw new ApiError(409,'Invalid lifecycle transition');}
  const [updated]=await tx.update(encounters).set({state,status:state.status,version:state.version,updatedAt:new Date()}).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId),eq(encounters.version,version))).returning();
  if(!updated) throw new ApiError(409,'Stale encounter version');
  await tx.insert(events).values({encounterId:id,version:state.version,actorId:user,kind:action});
  await recordCompletion(tx,updated,isV2Combat(state)?Math.max(1,state.round):previous.turn?.round??1,user);
  if (previous.status!=='completed' && state.status==='completed' && isV2Combat(state) && access.campaign.settings.progressionRevision
    && await encounterProgressionContext(tx,updated)) {await finishProgressionHealth(tx,state);await releaseProgressionRoster(tx,updated);}
  return visible(updated);
 });
}

function archiveEligible({status,state,version}:Pick<Row,'status'|'state'|'version'>) {
 return (status==='setup'||status==='completed')&&state.status===status&&state.version===version;
}

export async function setPersistentEncounterArchived(user:string,campaignId:string,id:string,archive:boolean,version:number,updatedAt:string){
 return db.transaction(async tx=>{
  await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for('update');
  const access=await requireCampaignMember(user,campaignId,tx);
  const [row]=await tx.select().from(encounters).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId))).for('update');
  if(!row) throw new ApiError(404,'Encounter not found');
  readEncounter(row);
  const permissions=campaignPermissions(access);
  if(!row.createdBy||row.createdBy!==user||!canManageEncounter(permissions,row.createdBy,user,access.campaign.playMode==='solo'))
   throw new ApiError(403,'Encounter ownership and management permission required');
  if(!archiveEligible(row))
   throw new ApiError(409,'This encounter cannot be archived or restored in its current lifecycle state.');
  if(Boolean(row.archivedAt)===archive)return visible(row);
  if(row.version!==version||row.updatedAt.toISOString()!==updatedAt)
   throw new ApiError(409,'The encounter changed. Refresh the encounter list before trying again.');
  const changedAt=new Date(Math.max(Date.now(),row.updatedAt.getTime()+1));
  const [updated]=await tx.update(encounters).set({archivedAt:archive?changedAt:null,archivedBy:archive?user:null,updatedAt:changedAt})
   .where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId))).returning();
  return visible(updated);
 });
}

export async function encounterOverview(user:string,campaignId:string,page:number,gm=false,archived=false){
 const access=await requireCampaignMember(user,campaignId);
 const permissions=campaignPermissions(access);
 if(!permissions.owner&&!permissions.dm&&!permissions.player)throw new ApiError(403,'Battle access unavailable');
 if((gm||archived)&&!permissions.owner&&!permissions.dm)throw new ApiError(403,'GM permission required');
 const limit=18;
 const scope=eq(encounters.campaignId,campaignId);
 const [totals,rows,trainers,archiveTotals]=await Promise.all([
  db.select({status:encounters.status,total:count()}).from(encounters).where(and(scope,isNull(encounters.archivedAt))).groupBy(encounters.status),
  db.select({id:encounters.id,status:encounters.status,version:encounters.version,createdAt:encounters.createdAt,updatedAt:encounters.updatedAt,
    campaignId:encounters.campaignId,createdBy:encounters.createdBy,state:encounters.state,lobby:encounters.lobby,archivedAt:encounters.archivedAt})
   .from(encounters).where(and(scope,archived?isNotNull(encounters.archivedAt):isNull(encounters.archivedAt),inArray(encounters.status,gm?['setup','active','paused','completed']:['setup','active','paused'])))
   .orderBy(desc(encounters.updatedAt),encounters.id).limit(limit+1).offset(page*limit),
  gm?db.select({total:count()}).from(campaignCharacters).innerJoin(campaignMembers,eq(campaignCharacters.memberId,campaignMembers.id)).where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.status,'active'),eq(campaignMembers.isPlayer,true))):undefined,
  gm?db.select({total:count()}).from(encounters).where(and(scope,isNotNull(encounters.archivedAt))):undefined,
 ]);
 const total=(status:Row['status'])=>totals.find(row=>row.status===status)?.total??0;
 return {
  campaignName:access.campaign.name,isPlayer:permissions.player,manager:permissions.owner||permissions.dm,
  campaignActive:access.campaign.status==='active',canCreate:permissions.createEncounter,
  counts:{preparing:total('setup'),ongoing:total('active')+total('paused'),completed:total('completed')},
  hasMore:rows.length>limit,
  ...(gm&&{archivedCount:archiveTotals?.[0]?.total??0,activeCount:total('active'),trainerCount:trainers?.[0]?.total,dmMode:access.campaign.dmMode,difficulty:access.campaign.settings.difficulty,owner:permissions.owner,ownerPlays:access.membership.isPlayer,playMode:access.campaign.playMode,importPolicy:access.campaign.settings.characterImportPolicy}),
  encounters:rows.slice(0,limit).flatMap(row=>{
   let state:StoredCombat;
   try{state=readEncounter(row);}catch{return [];}
   const v2=isV2Combat(state)?state:null;
   const lobby=row.lobby;
   const owners=lobby?new Set(Object.values(lobby.owners)):null;
   const readiness=v2&&lobby?v2Readiness(v2,lobby.ready):null;
   return [{id:row.id,status:row.status,version:row.version,createdAt:row.createdAt,updatedAt:row.updatedAt,
    kind:state.kind,battlefield:state.rules.battlefield,round:v2?v2.round||undefined:state.turn?.round,modelVersion:v2?2:1,
    combatants:row.state.combatants.length,
    readiness:readiness?{total:readiness.total,ready:readiness.ready}:owners?{total:owners.size,ready:[...owners].filter(id=>lobby?.ready[id]===true).length}:null,
    ...(gm&&{owned:row.createdBy===user,archivedAt:row.archivedAt,cancelled:row.state.result?.kind==='terminated'&&row.state.initiative?.length===0,archiveEligible:archiveEligible(row),difficultyOverride:row.state.difficultyOverride??'campaign'}),
    canManage:canManageEncounter(permissions,row.createdBy,user,access.campaign.playMode==='solo')}];
  }),
 };
}
