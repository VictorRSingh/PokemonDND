import {and,eq,sql} from 'drizzle-orm';
import {campaignCharacters,campaignPokemon} from '@/db/schema/campaigns';
import {ApiError} from '@/lib/game-api';
import {centerHealth} from '@/engine/core/handbook-recovery';
import type {AdventureTx} from './adventure-store';
import type {CampaignAccess} from './campaign-permissions';
import {awardPokemonXp,pinnedProgressionRules} from './campaign-advancement';
import {readProgressionPolicy} from './progression-policy';
import {assertPokemonFree,readTravellingTeam} from './travelling-team';

/** Called under the adventure writer's campaign lock, after current-visit validation. */
export async function healAtBellwater(tx:AdventureTx,access:CampaignAccess,regionId:string,location:string){
 const {campaign,membership}=access;
 if(!membership.isPlayer||campaign.playMode!=='solo'||campaign.dmMode!=='automated')throw new ApiError(403,'Automated solo trainer recovery only.');
 if(location!=='landing')throw new ApiError(409,'Return to Reed Landing to visit the healing centre.');
 const {rows:[region]}=await tx.execute<{source:string}>(sql`select source from adventure_regions where id=${regionId} and campaign_id=${campaign.id}`);
 if(region?.source!=='bellwater')throw new ApiError(409,'This world has no configured healing centre.');
 const revision=campaign.settings.progressionRevision;
 if(!revision)throw new ApiError(409,'Enable campaign progression before using recovery.');
 const policy=await readProgressionPolicy(tx,campaign.id,revision);
 if(!policy.settings.persistentResources.hp)throw new ApiError(409,'Persistent HP is not enabled.');
 if(policy.settings.permanentDeath!=='disabled')throw new ApiError(409,'Recovery requires a GM ruling for this campaign.');
 const [trainer]=await tx.select().from(campaignCharacters).where(eq(campaignCharacters.memberId,membership.id));
 if(!trainer)throw new ApiError(409,'Create a campaign trainer first.');
 const team=await readTravellingTeam(tx,campaign.id,trainer.id);
 const ids=team.slots.filter((id):id is string=>id!==null);
 if(!ids.length)throw new ApiError(409,'Select a travelling team first.');
 await assertPokemonFree(tx,campaign.id,ids);
 const owned=await tx.select().from(campaignPokemon).where(eq(campaignPokemon.characterId,trainer.id)).for('update');
 let restored=0,healed=0;
 for(const id of ids){
  const row=owned.find(p=>p.id===id);
  if(!row)throw new ApiError(409,'Travelling team needs review.');
  const health=centerHealth(row.data.hit_points,row.data.current_hit_points);
  if(!health.restored&&!row.data.captured_conditions?.nonvolatile&&!row.data.captured_conditions?.volatile.length)continue;
  await tx.update(campaignPokemon).set({data:{...row.data,current_hit_points:health.hp,captured_conditions:undefined},updatedAt:new Date()}).where(and(eq(campaignPokemon.id,id),eq(campaignPokemon.characterId,trainer.id)));
  await tx.execute(sql`update campaign_pokemon_progression set revision=revision+1 where campaign_id=${campaign.id} and pokemon_id=${id}`);
  if(pinnedProgressionRules(policy)?.pokemon){const {rows}=await tx.execute(sql`select 1 from campaign_pokemon_progression where campaign_id=${campaign.id} and pokemon_id=${id}`);if(rows.length)await awardPokemonXp(tx,policy,campaign.id,'recovery',trainer.id,id,0,false);}
  healed++;restored+=health.restored;
 }
 return {kind:'party-healed',detail:{message:healed?'Chansey restored your travelling party to full HP.':'Your travelling party is already healthy.',healed,restored},result:{healed,restored}};
}
