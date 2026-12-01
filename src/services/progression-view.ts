import { and,eq,sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaignCharacters,campaignPokemon } from '@/db/schema/campaigns';
import { campaignPermissions, requireCampaignMember } from './campaign-permissions';
import { readProgressionPolicy } from './progression-policy';
import { readTravellingTeam } from './travelling-team';

export function getProgressionView(user:string,campaignId:string) {
  return db.transaction(async tx => {
    await tx.execute(sql`select id from campaigns where id=${campaignId} for share`);
    const access=await requireCampaignMember(user,campaignId,tx);
    const {owner,dm,player}=campaignPermissions(access);
    const {campaign,membership}=access;
    const revision=campaign.settings.progressionRevision;
    const common={canManagePolicy:owner,canReviewImports:owner||dm,active:campaign.status==='active',
      importPolicy:campaign.settings.characterImportPolicy};
    if (!revision) return {...common,policy:null,collection:[],team:null,imports:[],trainer:null};
    const policy=await readProgressionPolicy(tx,campaignId,revision);
    const [trainer]=player ? await tx.select({id:campaignCharacters.id,name:campaignCharacters.name,
      imported:campaignCharacters.sourceCharacterId,profile:campaignCharacters.skillProfile})
      .from(campaignCharacters).where(eq(campaignCharacters.memberId,membership.id)) : [];
    const collection=trainer ? await tx.select({id:campaignPokemon.id,name:campaignPokemon.name,
      nickname:sql<string|null>`${campaignPokemon.data}->>'given_name'`}).from(campaignPokemon)
      .where(eq(campaignPokemon.characterId,trainer.id)).orderBy(campaignPokemon.name,campaignPokemon.id) : [];
    const team=trainer ? await readTravellingTeam(tx,campaignId,trainer.id) : null;
    const {rows:imports}=await tx.execute<{id:string;own:boolean;character_name:string;collection_count:number;status:string}>(sql`
      select id,member_id=${membership.id} as own,character_name,collection_count,status
      from campaign_import_requests where campaign_id=${campaignId}
      and (member_id=${membership.id} or (${owner||dm} and status='pending'))
      order by created_at desc,id limit 30`);
    return {...common,policy,collection,team,imports,trainer:trainer ?? null};
  });
}
export type ProgressionView = Awaited<ReturnType<typeof getProgressionView>>;
