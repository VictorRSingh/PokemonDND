import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaigns, campaignEncounters } from '@/db/schema/campaigns';
import { ApiError } from '@/lib/game-api';
import { requireCampaignMember, requireCampaignOwner } from './campaign-permissions';
import type { AdventureTx } from './adventure-store';
import { progressionPolicyInput, type PolicySnapshot, type ProgressionPolicy } from '@/engine/core/progression-policy';
import { generatedPokemon } from '@/engine/core/persistent-combat';
import { gameData } from './game-data';
import { availableProgressionRules } from '@/engine/core/progression-rewards';

export async function progressionSchemaReady(tx:AdventureTx){
 const {rows:[row]}=await tx.execute<{ready:boolean}>(sql`select to_regclass('public.campaign_progression_policies') is not null and to_regclass('public.encounter_progression_roster') is not null as ready`);
 return !!row?.ready;
}

export async function lockedProgressionAccess(tx: AdventureTx, campaignId: string, user: string) {
  await tx.execute(sql`select id from campaigns where id=${campaignId} for update`);
  const access = await requireCampaignMember(user,campaignId,tx);
  if (access.campaign.status !== 'active') throw new ApiError(409,'Campaign must be active.');
  return access;
}

export async function readProgressionPolicy(tx: AdventureTx, campaignId: string, revision: number): Promise<PolicySnapshot> {
  const {rows:[row]} = await tx.execute<{ settings:{rules?:unknown;policy?:unknown}|null }>(sql`
    select settings from campaign_progression_policies where campaign_id=${campaignId} and revision=${revision}`);
  const stored = row?.settings;
  const parsed = progressionPolicyInput.safeParse(stored?.policy ?? stored);
  if (!parsed.success) throw new ApiError(409,'The campaign progression policy is unavailable.');
  return {revision,settings:parsed.data,ruleTableVersion:typeof stored?.rules==='string'?stored.rules:null};
}

export function saveProgressionPolicy(user: string, campaignId: string, expectedRevision: number, settings: ProgressionPolicy) {
  return db.transaction(async tx => {
    const access = await lockedProgressionAccess(tx,campaignId,user);
    requireCampaignOwner(access);
    if(access.campaign.settings.storyVersion)throw new ApiError(403,"Official story progression is defined by the game.");
    if(!await progressionSchemaReady(tx))throw new ApiError(409,'Apply the RF4 progression migration before enabling this policy.');
    const current = access.campaign.settings.progressionRevision ?? 0;
    if (current !== expectedRevision || current === 2147483647) throw new ApiError(409,'Refresh the campaign progression policy.');
    if (!current) {
      const [live] = await tx.select({id:campaignEncounters.id}).from(campaignEncounters)
        .where(and(eq(campaignEncounters.campaignId,campaignId),inArray(campaignEncounters.status,['active','paused']))).limit(1);
      const {rows} = await tx.execute(sql`select 1 from adventure_runs where campaign_id=${campaignId} and status='running' limit 1`);
      if (live || rows.length) throw new ApiError(409,'Finish active or paused battles and the current adventure before enabling progression.');
    }
    const registry = gameData();
    for (const key of settings.starters) {
      try {
        if (registry.getSpecies(key)?.id !== key) throw Error('Unknown species');
        generatedPokemon(registry,key,'starter-validation','side-0',{x:0,y:0,elevation:0});
      } catch { throw new ApiError(400,'Starter cannot be prepared for battle: '+key); }
    }
    if (settings.restrictedImport?.allowedSpecies.some(key => registry.getSpecies(key)?.id !== key))
      throw new ApiError(400,'Restricted imports require canonical species IDs.');
    if (access.campaign.settings.characterImportPolicy === 'restricted' && !settings.restrictedImport)
      throw new ApiError(400,'Set the permitted species, level and collection size for restricted import.');
    const revision = current + 1;
    const ruleTableVersion=availableProgressionRules()?.version??null;
    await tx.execute(sql`insert into campaign_progression_policies(campaign_id,revision,contract_version,settings,created_by)
      values (${campaignId},${revision},1,${JSON.stringify({policy:settings,rules:ruleTableVersion})}::jsonb,${user})`);
    await tx.update(campaigns).set({settings:{...access.campaign.settings,progressionRevision:revision},updatedAt:new Date()})
      .where(eq(campaigns.id,campaignId));
    return {revision,settings,ruleTableVersion};
  });
}
