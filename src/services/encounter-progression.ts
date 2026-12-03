import { sql } from 'drizzle-orm';
import { ApiError } from '@/lib/game-api';
import type { V2Command, V2Encounter, V2Events } from '@/engine/core/v2/types';
import type { AdventureTx } from './adventure-store';
import { assertPokemonFree } from './travelling-team';

type Scope = { campaignId:string; id:string };

export async function createProgressionContext(tx:AdventureTx,scope:Scope) {
  await tx.execute(sql`insert into encounter_progression_contexts(campaign_id,encounter_id)
    values (${scope.campaignId},${scope.id})`);
}

export async function encounterProgressionContext(tx:AdventureTx,scope:Scope) {
  const {rows:[context]} = await tx.execute<{policy_revision:number|null;launch_version:number|null}>(sql`
    select policy_revision,launch_version from encounter_progression_contexts where
    campaign_id=${scope.campaignId} and encounter_id=${scope.id}`);
  return context;
}

async function getSelection(tx:AdventureTx,scope:Scope,pokemonId:string) {
  const {rows:[selection]} = await tx.execute<{
    trainer_id:string;member_id:string;roster_revision:number;asset_revision:number;data:{hit_points:number;current_hit_points:number|null};
  }>(sql`select slot.trainer_id,trainer.member_id,roster.revision as roster_revision,coalesce(asset.revision,0) as asset_revision,pokemon.data
    from campaign_team_slots slot join campaign_travelling_rosters roster using(campaign_id,trainer_id)
    join campaign_characters trainer on trainer.id=slot.trainer_id
    join campaign_pokemon pokemon on pokemon.id=slot.pokemon_id and pokemon.character_id=trainer.id
    join campaign_members seat on seat.id=trainer.member_id and seat.status='active' and seat.is_player
    left join campaign_pokemon_progression asset on asset.campaign_id=slot.campaign_id and asset.pokemon_id=slot.pokemon_id
    where slot.campaign_id=${scope.campaignId} and slot.pokemon_id=${pokemonId}`);
  if (!selection) throw new ApiError(409,'Select this Pokémon in the travelling team before registering for battle.');
  return selection;
}

export async function verifyProgressionLaunch(tx:AdventureTx,state:V2Encounter,managed:boolean) {
  const owned = state.combatants.filter(actor=>actor.teamId);
  await assertPokemonFree(tx,state.campaignId,owned.map(actor=>actor.id),state.id);
  if (!managed) return;
  const {rows} = await tx.execute<{
    pokemon_id:string;trainer_id:string;member_id:string;roster_revision:number;asset_revision:number;
  }>(sql`select pokemon_id,trainer_id,member_id,roster_revision,asset_revision from encounter_progression_roster
    where campaign_id=${state.campaignId} and encounter_id=${state.id}`);
  for (const actor of owned) {
    const saved = rows.find(row=>row.pokemon_id === actor.id);
    const current = await getSelection(tx,state,actor.id);
    if (!saved || saved.trainer_id !== actor.teamId || saved.trainer_id !== current.trainer_id
      || saved.member_id !== current.member_id || saved.roster_revision !== current.roster_revision
      || saved.asset_revision !== current.asset_revision || current.data.hit_points!==actor.maximumHP
      || (current.data.current_hit_points??current.data.hit_points)!==actor.currentHP)
      throw new ApiError(409,'An enrolled roster changed. Remove and re-register the affected Pokémon.');
  }
}

export async function recordProgressionCombat(tx:AdventureTx,before:V2Encounter,state:V2Encounter,command:V2Command,
  events:V2Events|undefined,policyRevision:number) {
  const {campaignId,id,version} = state;
  if (before.status==='setup') {
    if (command.action==='register' && command.side===0 && command.selection.kind==='roster') {
      const pokemonId = command.selection.pokemonId;
      const selection = await getSelection(tx,state,pokemonId);
      await tx.execute(sql`insert into encounter_progression_roster(campaign_id,encounter_id,pokemon_id,trainer_id,member_id,roster_revision,asset_revision)
        values (${campaignId},${id},${pokemonId},${selection.trainer_id},${selection.member_id},${selection.roster_revision},${selection.asset_revision})`);
    } else if (command.action==='remove-setup' && before.combatants.some(actor=>actor.id===command.actorId && actor.teamId)) {
      await tx.execute(sql`delete from encounter_progression_roster where campaign_id=${campaignId}
        and encounter_id=${id} and pokemon_id=${command.actorId}`);
    } else if (command.action==='start' && state.status!=='setup') {
      await tx.execute(sql`update encounter_progression_contexts set policy_revision=${policyRevision},launch_version=${version}
        where campaign_id=${campaignId} and encounter_id=${id} and launch_version is null`);
      await tx.execute(sql`update encounter_progression_roster set reserved=true
        where campaign_id=${campaignId} and encounter_id=${id}`);
    }
  }
  const entered = events?.entries.filter(entry=>state.combatants.some(actor=>actor.id===entry.actorId && actor.teamId)) ?? [];
  for (const entry of entered) {
    await tx.execute(sql`update encounter_progression_roster set first_entry_version=${version}
      where campaign_id=${campaignId} and encounter_id=${id} and pokemon_id=${entry.actorId} and first_entry_version is null`);
  }
}

export async function releaseProgressionRoster(tx:AdventureTx,scope:Scope) {
  await tx.execute(sql`update encounter_progression_roster set reserved=false
    where campaign_id=${scope.campaignId} and encounter_id=${scope.id} and reserved`);
}

/** Called in the same campaign-locked transaction as the first terminal transition. */
export async function finishProgressionHealth(tx:AdventureTx,state:V2Encounter){
 if(state.status!=='completed')return;
 const context=await encounterProgressionContext(tx,state);
 // A cancelled preparation has never pinned a policy or reserved the roster.
 if(!context?.policy_revision||!context.launch_version)return;
 const {readProgressionPolicy}=await import('./progression-policy');
 const policy=await readProgressionPolicy(tx,state.campaignId,context.policy_revision);
 if(!policy.settings.persistentResources.hp)return;
 const {terminalHealth}=await import('@/engine/core/persistent-health');
 const {rows}=await tx.execute<{pokemon_id:string;trainer_id:string;first_entry_version:number|null;reserved:boolean;asset_revision:number}>(sql`
   select pokemon_id,trainer_id,first_entry_version,reserved,asset_revision from encounter_progression_roster
   where campaign_id=${state.campaignId} and encounter_id=${state.id} order by pokemon_id for update`);
 if(rows.some(row=>!row.reserved))throw new ApiError(409,'Encounter health reservation is unavailable.');
 const changes=terminalHealth(state,rows.map(row=>({pokemonId:row.pokemon_id,trainerId:row.trainer_id,entered:row.first_entry_version!==null})));
 for(const change of changes){
  const enrollment=rows.find(row=>row.pokemon_id===change.pokemonId)!;
  const {rows:[saved]}=await tx.execute<{data:{hit_points:number;current_hit_points:number|null};asset_revision:number}>(sql`
    select p.data,coalesce(a.revision,0) as asset_revision
    from campaign_pokemon p join campaign_characters t on t.id=p.character_id
    left join campaign_pokemon_progression a on a.campaign_id=t.campaign_id and a.pokemon_id=p.id
    where t.campaign_id=${state.campaignId} and t.id=${change.trainerId} and p.id=${change.pokemonId} for update of p`);
  if(!saved||saved.asset_revision!==enrollment.asset_revision||saved.data.hit_points!==change.max)
    throw new ApiError(409,'The reserved Pokemon changed; review its health before completing this encounter.');
  if((saved.data.current_hit_points??saved.data.hit_points)===change.hp)continue;
  await tx.execute(sql`update campaign_pokemon set data=jsonb_set(data,'{current_hit_points}',to_jsonb(${change.hp}::integer)),updated_at=now()
    where id=${change.pokemonId} and character_id=${change.trainerId}`);
  await tx.execute(sql`update campaign_pokemon_progression set revision=revision+1 where campaign_id=${state.campaignId} and pokemon_id=${change.pokemonId}`);
 }
}
