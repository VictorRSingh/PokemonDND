import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaigns, campaignCharacters, campaignPokemon } from '@/db/schema/campaigns';
import { grantStarter, importCampaignTrainer } from './campaign-onboarding';
import { ApiError } from '@/lib/game-api';
import { requireCampaignMember } from './campaign-permissions';

type Input = { mode: 'new'; name: string; starter?: string } | { mode: 'import'; sourceCharacterId: string };
export async function getCampaignCharacter(userId: string, id: string) {
  return db.transaction(async tx => {
    await tx.select({id: campaigns.id}).from(campaigns).where(eq(campaigns.id,id)).for('share');
    const {membership} = await requireCampaignMember(userId,id,tx);
    if (!membership.isPlayer) throw new ApiError(403,'Trainer permission required');
    const [character] = await tx.select().from(campaignCharacters).where(eq(campaignCharacters.memberId,membership.id));
    return character ? {character, pokemon: await tx.select().from(campaignPokemon).where(eq(campaignPokemon.characterId,character.id))} : null;
  });
}
export async function createCampaignCharacter(userId: string, id: string, input: Input) {
  return db.transaction(async tx => {
    await tx.select({id: campaigns.id}).from(campaigns).where(eq(campaigns.id,id)).for('update');
    const {campaign,membership} = await requireCampaignMember(userId,id,tx);
    if (!membership.isPlayer) throw new ApiError(403,'Trainer permission required');
    if (campaign.status !== 'active') throw new ApiError(409,'Campaign is not active');
    const [existing] = await tx.select({id:campaignCharacters.id}).from(campaignCharacters).where(eq(campaignCharacters.memberId,membership.id));
    if (existing) throw new ApiError(409,'Campaign trainer already exists');
    if (input.mode === 'import') return importCampaignTrainer(tx,{campaign,membership},userId,input.sourceCharacterId);
    const [character] = await tx.insert(campaignCharacters).values({memberId:membership.id,name:input.name}).returning();
    const owned = input.starter ? [await grantStarter(tx,{campaign,membership},character.id,input.starter)] : [];
    if (campaign.settings.progressionRevision) await tx.execute(sql`update campaign_import_requests set status='withdrawn'
      where campaign_id=${id} and member_id=${membership.id} and status='pending'`);
    return {character,pokemon:owned};
  });
}

/** Read only active player rosters, restricted to campaign owner/DM. */
export async function listBattleRoster(userId:string,id:string,page?:{limit:number;offset:number},encounterId?:string) {
  const access=await requireCampaignMember(userId,id);
  const {campaignPermissions}=await import('./campaign-permissions');
  const permissions=campaignPermissions(access);
  if(!permissions.owner&&!permissions.dm&&!permissions.player)throw new ApiError(403,'Player permission required');
  const {campaignMembers}=await import('@/db/schema/campaigns');
  const query=db.select({id:campaignPokemon.id,trainerId:campaignCharacters.id,trainerName:campaignCharacters.name,name:campaignPokemon.name,number:campaignPokemon.number,data:campaignPokemon.data})
    .from(campaignPokemon).innerJoin(campaignCharacters,eq(campaignPokemon.characterId,campaignCharacters.id))
    .innerJoin(campaignMembers,eq(campaignCharacters.memberId,campaignMembers.id))
    .where(and(eq(campaignMembers.campaignId,id),eq(campaignMembers.status,'active'),eq(campaignMembers.isPlayer,true),access.campaign.playMode!=='multiplayer'&&(permissions.owner||permissions.dm)?undefined:eq(campaignMembers.id,access.membership.id),
      access.campaign.settings.progressionRevision&&encounterId?sql`(
        not exists(select 1 from encounter_progression_contexts where campaign_id=${id} and encounter_id=${encounterId})
        or exists(select 1 from campaign_team_slots where campaign_id=${id} and pokemon_id=${campaignPokemon.id}))`:undefined));
  return page?query.orderBy(campaignCharacters.id,campaignPokemon.id).limit(page.limit).offset(page.offset):query;
}
