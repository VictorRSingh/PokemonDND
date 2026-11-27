import {recordCompletion} from './persistent-history';
import { randomUUID, randomBytes } from 'node:crypto';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { campaigns, campaignEncounters as encounters, campaignEncounterEvents as events } from '@/db/schema/campaigns';
import { createCampaignEncounter } from '@/engine/core/campaign-rules';
import { publicEncounter, transitionEncounter, canManageEncounter, type LifecycleAction } from '@/engine/core/persistent-lifecycle';
import type { EncounterKind } from '@/engine/core/types';
import { ApiError } from '@/lib/game-api';
import { requireCampaignMember, campaignPermissions } from './campaign-permissions';
type Row = typeof encounters.$inferSelect;
function visible(row:Row) { return {...row,state:publicEncounter(row.state)}; }
export async function createPersistentEncounter(user:string,campaignId:string,kind:EncounterKind) {
 return db.transaction(async tx=>{
  await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for('update');
  const access=await requireCampaignMember(user,campaignId,tx);
  if(!campaignPermissions(access).createEncounter) throw new ApiError(403,'Encounter creation permission required');
  if(access.campaign.status!=='active') throw new ApiError(409,'Campaign must be active');
  const id=randomUUID(); let state=createCampaignEncounter(access.campaign,id,kind,randomBytes(4).readUInt32LE());
  const multiplayer=access.campaign.playMode==='multiplayer';
  if(multiplayer)state={...state,rules:{...state.rules,initiative:'individual'}};
  const [row]=await tx.insert(encounters).values({id,campaignId,createdBy:user,status:state.status,version:state.version,state,lobby:multiplayer?{owners:{},ready:{}}:null}).returning();
  await tx.insert(events).values({encounterId:id,version:state.version,actorId:user,kind:'created'});
  return visible(row);
 });
}
export async function listPersistentEncounters(user:string,campaignId:string) {
 await requireCampaignMember(user,campaignId);
 return (await db.select({id:encounters.id,status:encounters.status,version:encounters.version,createdAt:encounters.createdAt,updatedAt:encounters.updatedAt}).from(encounters).where(eq(encounters.campaignId,campaignId)).orderBy(desc(encounters.createdAt)).limit(50));
}
export async function getPersistentEncounter(user:string,campaignId:string,id:string) {
 await requireCampaignMember(user,campaignId);
 const [row]=await db.select().from(encounters).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId)));
 if(!row) throw new ApiError(404,'Encounter not found');
 const log=await db.select().from(events).where(eq(events.encounterId,id)).orderBy(events.version);
 return {...visible(row),events:log};
}
export async function changePersistentEncounter(user:string,campaignId:string,id:string,action:LifecycleAction,version:number) {
 return db.transaction(async tx=>{
  await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for('update');
  const access=await requireCampaignMember(user,campaignId,tx);
  const [row]=await tx.select().from(encounters).where(and(eq(encounters.id,id),eq(encounters.campaignId,campaignId))).for('update');
  if(!row) throw new ApiError(404,'Encounter not found');
  if(!canManageEncounter(campaignPermissions(access),row.createdBy,user,access.campaign.playMode==='solo')) throw new ApiError(403,'Encounter management permission required');
  if(action==='resume' && access.campaign.status!=='active') throw new ApiError(409,'Campaign must be active');
  if(row.version!==version) throw new ApiError(409,'Stale encounter version');
  let state; try {state=transitionEncounter(row.state,action,version);} catch {throw new ApiError(409,'Invalid lifecycle transition');}
  const [updated]=await tx.update(encounters).set({state,status:state.status,version:state.version,updatedAt:new Date()}).where(and(eq(encounters.id,id),eq(encounters.version,version))).returning();
  if(!updated) throw new ApiError(409,'Stale encounter version');
  await tx.insert(events).values({encounterId:id,version:state.version,actorId:user,kind:action});
  await recordCompletion(tx,updated,row.state.turn?.round??1,user);
  return visible(updated);
 });
}

export async function encounterOverview(user:string,campaignId:string,page:number){
 const access=await requireCampaignMember(user,campaignId);
 const permissions=campaignPermissions(access);
 if(!permissions.owner&&!permissions.dm&&!permissions.player)throw new ApiError(403,'Battle access unavailable');
 const limit=18;
 const [totals,rows]=await Promise.all([
  db.select({status:encounters.status,total:count()}).from(encounters).where(eq(encounters.campaignId,campaignId)).groupBy(encounters.status),
  db.select({id:encounters.id,status:encounters.status,version:encounters.version,createdAt:encounters.createdAt,updatedAt:encounters.updatedAt,
    createdBy:encounters.createdBy,state:encounters.state,lobby:encounters.lobby})
   .from(encounters).where(and(eq(encounters.campaignId,campaignId),inArray(encounters.status,['setup','active','paused'])))
   .orderBy(desc(encounters.updatedAt),encounters.id).limit(limit+1).offset(page*limit),
 ]);
 const total=(status:Row['status'])=>totals.find(row=>row.status===status)?.total??0;
 return {
  campaignName:access.campaign.name,isPlayer:permissions.player,manager:permissions.owner||permissions.dm,
  campaignActive:access.campaign.status==='active',canCreate:permissions.createEncounter,
  counts:{preparing:total('setup'),ongoing:total('active')+total('paused'),completed:total('completed')},
  hasMore:rows.length>limit,
  encounters:rows.slice(0,limit).map(row=>{
   const lobby=row.lobby;
   const owners=lobby?new Set(Object.values(lobby.owners)):null;
   return {id:row.id,status:row.status,version:row.version,createdAt:row.createdAt,updatedAt:row.updatedAt,
    kind:row.state.kind,battlefield:row.state.rules.battlefield,round:row.state.turn?.round,
    combatants:row.state.combatants.length,
    readiness:owners?{total:owners.size,ready:[...owners].filter(id=>lobby?.ready[id]===true).length}:null,
    canManage:canManageEncounter(permissions,row.createdBy,user,access.campaign.playMode==='solo')};
  }),
 };
}
