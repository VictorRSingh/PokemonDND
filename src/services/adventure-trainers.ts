import { and, eq, sql } from 'drizzle-orm';
import { campaignCharacters, campaignMembers } from '@/db/schema/campaigns';
import { defaultTrainerSkillProfile, trainerSkillProfileInput, type TrainerSkillProfile } from '@/engine/core/trainer-skill';
import { ApiError } from '@/lib/game-api';
import type { AdventureTx } from './adventure-store';

export function adventureTrainerProfile(stored:unknown) {
  if(stored==null)return defaultTrainerSkillProfile;
  const parsed=trainerSkillProfileInput.safeParse(stored);
  if(!parsed.success)throw new ApiError(409,'The GM needs to correct this trainer’s skill profile.');
  return parsed.data;
}

export async function listAdventureTrainers(tx:AdventureTx,campaignId:string) {
  return tx.select({id:campaignCharacters.id,name:campaignCharacters.name,profile:campaignCharacters.skillProfile})
    .from(campaignCharacters).innerJoin(campaignMembers,eq(campaignCharacters.memberId,campaignMembers.id))
    .where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.status,'active'),eq(campaignMembers.isPlayer,true)))
    .orderBy(campaignCharacters.name,campaignCharacters.id);
}

export async function recordAdventureTrainer(tx:AdventureTx,campaignId:string,trainerId:string,profile:TrainerSkillProfile) {
  const trainer=await tx.update(campaignCharacters).set({skillProfile:profile,updatedAt:sql`statement_timestamp()`})
    .where(and(eq(campaignCharacters.id,trainerId),sql`exists (select 1 from campaign_members member
      where member.id=${campaignCharacters.memberId} and member.campaign_id=${campaignId}
      and member.status='active' and member.is_player)`))
    .returning({id:campaignCharacters.id});
  if(!trainer.length)throw new ApiError(404,'Active campaign trainer not found.');
}
