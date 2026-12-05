import { and, eq, asc, isNull } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, campaignMembers, campaignInvitations, campaignCharacters } from "@/db/schema/campaigns";
import { users } from "@/db/schema/auth";
import { requireCampaignAdmission } from './campaign-start';
import { ApiError } from "@/lib/game-api";
import { requireCampaignMember, requireCampaignOwner } from "./campaign-permissions";
import { clearEncounterReadiness } from './multiplayer-readiness';

export async function listCampaignMembers(userId: string, campaignId: string, trainersOnly=false) {
  const access = await requireCampaignMember(userId, campaignId);
  const query=db.select({ id: campaignMembers.id, userId: campaignMembers.userId,
    name: users.name, image: users.image, trainerName: campaignCharacters.name, isDm: campaignMembers.isDm,
    isPlayer: campaignMembers.isPlayer, status: campaignMembers.status, joinedAt: campaignMembers.joinedAt })
    .from(campaignMembers).innerJoin(users, eq(users.id, campaignMembers.userId)).leftJoin(campaignCharacters, eq(campaignCharacters.memberId, campaignMembers.id))
    .where(and(eq(campaignMembers.campaignId, campaignId), access.campaign.ownerId === userId && !trainersOnly ? undefined : eq(campaignMembers.status, "active"),trainersOnly?eq(campaignMembers.isPlayer,true):undefined))
    .orderBy(asc(campaignMembers.joinedAt));
  return trainersOnly?query.limit(10):query;
}

export async function changeCampaignMember(userId: string, campaignId: string, memberId: string,
  patch: { isDm?: boolean; isPlayer?: boolean } | null) {
  return db.transaction(async tx => {
    // Serialize membership mutations on the campaign row. Future invitation and settings services must use the same lock.
    await tx.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.id, campaignId)).for("update");
    const access = await requireCampaignMember(userId, campaignId, tx);
    requireCampaignOwner(access);
    const { campaign } = access;
    const [target] = await tx.select().from(campaignMembers).where(and(eq(campaignMembers.id, memberId),
      eq(campaignMembers.campaignId, campaignId), eq(campaignMembers.status, "active"))).limit(1);
    if (!target) throw new ApiError(404, "Member not found");
    if (target.userId === campaign.ownerId) throw new ApiError(409, "Owner membership cannot be changed here");
    const members = await tx.select().from(campaignMembers).where(and(eq(campaignMembers.campaignId, campaignId), eq(campaignMembers.status, "active")));
    const next = patch === null ? null : { ...target, ...patch };
    if (next && !next.isDm && !next.isPlayer) throw new ApiError(400, "Member must be a DM or player");
    if (next?.isPlayer && !target.isPlayer) await requireCampaignAdmission(tx,campaign);
    if (next?.isDm && campaign.dmMode === "automated") throw new ApiError(400, "Automated campaigns cannot assign human DMs");
    const remaining = members.filter(m => m.id !== memberId);
    if (next) remaining.push(next);
    if (remaining.filter(m => m.isPlayer).length > campaign.settings.maxPlayers) throw new ApiError(409, "Player capacity exceeded");
    if (campaign.dmMode !== "automated" && !remaining.some(m => m.isDm)) throw new ApiError(409, "Campaign requires a DM");
    const now = new Date();
    if (patch === null || (next && !next.isPlayer)) await clearEncounterReadiness(tx,campaignId,target.id,campaign.playMode==='multiplayer'?target.userId:undefined);
    const [updated] = await tx.update(campaignMembers).set(patch === null
      ? { status: "removed", leftAt: now, isDm: false, isPlayer: false, updatedAt: now }
      : { ...patch, updatedAt: now }).where(eq(campaignMembers.id, target.id)).returning();
    if (patch === null || (next && !next.isDm && !(next.isPlayer && campaign.settings.allowPlayerInvites))) {
      await tx.update(campaignInvitations).set({revokedAt: now}).where(and(eq(campaignInvitations.campaignId,campaignId),eq(campaignInvitations.createdBy,target.userId),isNull(campaignInvitations.revokedAt)));
    }
    return updated;
  });
}

export async function leaveCampaign(userId: string, campaignId: string) {
  await db.transaction(async tx => {
    await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for("update");
    const {campaign,membership}=await requireCampaignMember(userId,campaignId,tx);
    if(campaign.ownerId===userId) throw new ApiError(409,"Owner cannot leave campaign");
    const active=await tx.select().from(campaignMembers).where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.status,"active")));
    if(campaign.dmMode!=="automated" && !active.some(m=>m.id!==membership.id && m.isDm)) throw new ApiError(409,"Campaign requires a DM");
    const now=new Date();
    await clearEncounterReadiness(tx,campaignId,membership.id,campaign.playMode==='multiplayer'?userId:undefined);
    await tx.update(campaignMembers).set({status:"left",isDm:false,isPlayer:false,leftAt:now,updatedAt:now}).where(eq(campaignMembers.id,membership.id));
    await tx.update(campaignInvitations).set({revokedAt:now}).where(and(eq(campaignInvitations.campaignId,campaignId),eq(campaignInvitations.createdBy,userId),isNull(campaignInvitations.revokedAt)));
  });
}
export async function restoreCampaignMember(userId:string,campaignId:string,memberId:string) {
  return db.transaction(async tx=>{
    await tx.select({id:campaigns.id}).from(campaigns).where(eq(campaigns.id,campaignId)).for("update");
    const access=await requireCampaignMember(userId,campaignId,tx);
    requireCampaignOwner(access);
    const {campaign}=access;
    const [target]=await tx.select().from(campaignMembers).where(and(eq(campaignMembers.id,memberId),eq(campaignMembers.campaignId,campaignId)));
    if(!target) throw new ApiError(404,"Member not found");
    if(target.status==="active") throw new ApiError(409,"Member already active");
    if(campaign.playMode!=="multiplayer")throw new ApiError(409,"Campaign is not accepting players");
    await requireCampaignAdmission(tx,campaign);
    const active=await tx.select({id:campaignMembers.id}).from(campaignMembers).where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.status,"active"),eq(campaignMembers.isPlayer,true)));
    if(active.length>=campaign.settings.maxPlayers) throw new ApiError(409,"Campaign is full");
    await clearEncounterReadiness(tx,campaignId,target.id,target.userId);
    const [updated]=await tx.update(campaignMembers).set({status:"active",isPlayer:true,isDm:false,leftAt:null,updatedAt:new Date()}).where(eq(campaignMembers.id,memberId)).returning();
    return updated;
  });
}
