import {sql} from 'drizzle-orm';
import type {AdventureTx} from './adventure-store';
import type {V2Encounter} from '@/engine/core/v2/types';
import {encounterProgressionContext} from './encounter-progression';
import {readProgressionPolicy} from './progression-policy';
import {pinnedProgressionRules,awardPokemonXp} from './campaign-advancement';
import {handbookBattleXp,allocateXp} from '@/engine/core/handbook-xp';
import {gameData} from './game-data';

export type BattleXpLine={pokemonId:string;name:string;xp:number;before:number;after:number};
export async function finishBattleXp(tx:AdventureTx,state:V2Encounter,soloAutomated:boolean):Promise<BattleXpLine[]>{
 const context=await encounterProgressionContext(tx,state);
 if(!context?.policy_revision||!context.launch_version)return [];
 const policy=await readProgressionPolicy(tx,state.campaignId,context.policy_revision);
 const rules=pinnedProgressionRules(policy);
 if(!rules?.pokemon||!soloAutomated)return [];
 const {campaignId,id}=state;
 if(state.status!=='completed'||state.result?.kind!=='victory'||state.result.winner!=='side-0')return [];
 const {rows:roster}=await tx.execute<{pokemon_id:string;trainer_id:string;first_entry_version:number|null}>(sql`
 select pokemon_id,trainer_id,first_entry_version from encounter_progression_roster
 where campaign_id=${campaignId} and encounter_id=${id} and reserved order by pokemon_id`);
 const {rows:captures}=await tx.execute<{target_id:string}>(sql`
 select details->'capture'->>'targetId' as target_id from campaign_encounter_events
 where encounter_id=${id} and kind='capture' and details->'capture'->>'success'='true' and details ? 'caughtPokemonId'`);
 const caught=new Set(captures.map(c=>c.target_id));
 const enemies=state.combatants.filter(a=>a.sideId==='side-1'&&(a.currentHP===0||caught.has(a.id)));
 const facts=enemies.map(a=>({id:a.id,species:a.pokemon.speciesId,level:a.level,caught:caught.has(a.id),base:handbookBattleXp(a.level,gameData().getSpecies(a.pokemon.speciesId)?.speciesRating??-1)}));
 const unsupported=facts.some(f=>f.base===undefined&&(!f.caught||policy.settings.captureXpBasisPoints>0));
 const pool=unsupported?0:facts.reduce((n,f)=>n+(f.caught?Math.floor((f.base??0)*policy.settings.captureXpBasisPoints/10000):f.base??0),0);
 const eligible=roster.filter(r=>r.first_entry_version!==null||state.combatants.some(a=>a.id===r.pokemon_id&&a.currentHP>0));
 const shares=allocateXp(pool,eligible.map(r=>r.first_entry_version!==null),policy.settings.reserveXpBasisPoints);
 const {rows:[batch]}=await tx.execute<{id:string}>(sql`insert into progression_reward_batches(campaign_id,encounter_id,source_kind,source_key,policy_revision,status,evidence)
 values (${campaignId},${id},'battle',${id},${policy.revision},${unsupported?'rules-unavailable':pool&&shares.some(Boolean)?'applied':'ineligible'},${JSON.stringify({facts,pool,allocation:'weighted-solo-v1'})}::jsonb)
 on conflict do nothing returning id`);
 if(!batch||unsupported)return [];
 const lines:BattleXpLine[]=[];
 for(const [i,row] of eligible.entries()){
  const xp=shares[i];if(!xp)continue;
  const actor=state.combatants.find(a=>a.id===row.pokemon_id&&a.teamId===row.trainer_id);
  if(!actor)throw Error('Missing enrolled XP recipient');
  const {before,after}=await awardPokemonXp(tx,policy,campaignId,id,row.trainer_id,row.pokemon_id,xp,actor.currentHP===0&&policy.settings.persistentResources.hp);
  await tx.execute(sql`insert into progression_reward_lines(campaign_id,batch_id,trainer_id,pokemon_id,allocation,xp,level_before,level_after)
 values (${campaignId},${batch.id},${row.trainer_id},${row.pokemon_id},${row.first_entry_version!==null?'participant':'reserve'},${xp},${before},${after})`);
  lines.push({pokemonId:actor.id,name:actor.name,xp,before,after});
 }
 return lines;
}
