import { createHash } from 'node:crypto';
import { and,eq,sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaignCharacters,campaignPokemon } from '@/db/schema/campaigns';
import type { PokemonData } from '@/db/schema/game';
import { ApiError } from '@/lib/game-api';
import { ABILITY_KEYS,type AbilityKey } from '@/engine/data/types';
import { canonicalId,moveId } from '@/engine/data/normalize/pokemon';
import { adventureTrainerProfile } from './adventure-trainers';
import { trainerSkillAbilities,trainerSkillProfileInput } from '@/engine/core/trainer-skill';
import { getConstitutionHpAdjustment,getEvolutionHpBonus } from '@/engine/core/hit-points';
import { availableProgressionRules,growthAcrossLevels,levelAfterAward,pokemonMoveChoiceLevels } from '@/engine/core/progression-rewards';
import { supportedBattleMoves } from '@/engine/core/battle';
import type { PolicySnapshot } from '@/engine/core/progression-policy';
import type { AdventureTx } from './adventure-store';
import { lockedProgressionAccess } from './progression-policy';
import { assertPokemonFree } from './travelling-team';
import { speciesData } from './campaign-onboarding';
import { gameData } from './game-data';

type PokemonRow = typeof campaignPokemon.$inferSelect;
type OfferKind = 'evolution'|'move'|'trainer-skill';
export function pinnedProgressionRules(policy:PolicySnapshot) {
  const rules=availableProgressionRules();
  return rules && rules.version===policy.ruleTableVersion ? rules : undefined;
}

async function offer(tx:AdventureTx,campaignId:string,trainerId:string,pokemonId:string|null,kind:OfferKind,
  triggerLevel:number,options:readonly string[],tableVersion:string,details:Record<string,unknown>={}) {
  if (!options.length) return;
  await tx.execute(sql`insert into campaign_advancement_offers(campaign_id,trainer_id,pokemon_id,kind,trigger_level,options,table_version,details)
    values (${campaignId},${trainerId},${pokemonId},${kind},${triggerLevel},${JSON.stringify(options)}::jsonb,${tableVersion},${JSON.stringify(details)}::jsonb)
    on conflict do nothing`);
}

async function ownedPokemon(tx:AdventureTx,trainerId:string,id:string) {
  const [row] = await tx.select().from(campaignPokemon).where(and(eq(campaignPokemon.characterId,trainerId),eq(campaignPokemon.id,id))).for('update');
  if (!row) throw new ApiError(409,'The reserved campaign Pokémon is unavailable.');
  return row;
}

function currentLevel(row:PokemonRow) { return row.data.current_level??row.data.level; }

export async function awardPokemonXp(tx:AdventureTx,policy:PolicySnapshot,campaignId:string,encounterId:string,
  trainerId:string,id:string,xp:number,faintedInBattle:boolean) {
  const rules=pinnedProgressionRules(policy);
  if (!rules?.pokemon) throw new ApiError(409,'A verified Pokémon XP writer is unavailable.');
  const row=await ownedPokemon(tx,trainerId,id);
  const before=currentLevel(row);
  const {rows:[previous]}=await tx.execute<{anchor_level:number;earned_xp:string;table_version:string}>(sql`
    select anchor_level,earned_xp,table_version from campaign_pokemon_progression
    where campaign_id=${campaignId} and pokemon_id=${id} for update`);
  if (previous && previous.table_version!==rules.version) throw new ApiError(409,'The Pokémon progression table changed.');
  const anchor=previous?.anchor_level??before;
  const earned=Number(previous?.earned_xp??0)+xp;
  const registry=gameData();
  const species=registry.getSpecies(canonicalId(row.name));
  if (!species || species.number!==row.number) throw new ApiError(409,'Campaign Pokémon species needs review.');
  const unlocked=levelAfterAward(anchor,earned,before,rules.pokemon.thresholds);
  const seed=createHash('sha256').update(JSON.stringify([campaignId,encounterId,id,policy.revision])).digest().readUInt32LE(0);
  const growth=growthAcrossLevels(species,Number(row.data.stats.con?.value),before,unlocked,policy.settings.hpGrowth,seed);
  const after=growth===null||faintedInBattle||(row.data.current_hit_points??row.data.hit_points)===0?before:unlocked;
  await tx.execute(sql`insert into campaign_pokemon_progression(campaign_id,pokemon_id,anchor_level,earned_xp,table_version)
    values (${campaignId},${id},${anchor},${earned},${rules.version})
    on conflict (campaign_id,pokemon_id) do update set earned_xp=excluded.earned_xp,revision=campaign_pokemon_progression.revision+1`);
  if (growth!==null&&after>before) {
    const hp=row.data.current_hit_points??row.data.hit_points;
    const data={...row.data,current_level:after,hit_points:row.data.hit_points+growth,
      current_hit_points:hp>0&&!faintedInBattle?hp+growth:hp};
    await tx.update(campaignPokemon).set({data,updatedAt:new Date()}).where(eq(campaignPokemon.id,id));
    const existingAbilities=row.data.selected_ability?canonicalId(row.data.selected_ability.split(':')[0]):undefined;
    const targets=species.evolutions.flatMap(evolution=>{
      const target=registry.getSpecies(evolution.targetSpeciesId);
      return evolution.requirement.kind==='level'&&evolution.requirement.minimum<=after&&target&&target.hitDie.kind==='die'&&after>=target.baseLevel
        &&(!existingAbilities||registry.getSpeciesAbility(target.id,existingAbilities))?[target.id]:[];
    });
    if (targets.length) {
      await tx.execute(sql`update campaign_advancement_offers set status='superseded',revision=revision+1
        where campaign_id=${campaignId} and pokemon_id=${id} and kind='evolution' and status='pending'`);
      const priorGrowth=growthAcrossLevels(species,Number(row.data.stats.con?.value),before,after-1,policy.settings.hpGrowth,seed)??0;
      await offer(tx,campaignId,trainerId,id,'evolution',after,targets,rules.version,{
        method:policy.settings.hpGrowth,seed,originalLevelGain:growth-priorGrowth,
      });
    }
    for (const level of pokemonMoveChoiceLevels.filter(value=>before<value&&value<=after)) {
      const known=new Set((row.data.selected_moves??[]).map(moveId));
      const choices=registry.getLearnableMoves(species.id,level).flatMap(entry=>
        entry.kind==='defined'&&supportedBattleMoves().includes(entry.move.id)&&!known.has(entry.move.id)?[entry.move.id]:[]);
      await offer(tx,campaignId,trainerId,id,'move',level,choices,rules.version);
    }
  }
  return {before,after};
}

export async function awardTrainerXp(tx:AdventureTx,policy:PolicySnapshot,campaignId:string,trainerId:string,xp:number) {
  const rules=pinnedProgressionRules(policy);
  if (!rules?.trainer) throw new ApiError(409,'A verified trainer XP writer is unavailable.');
  const [trainer]=await tx.select().from(campaignCharacters).where(eq(campaignCharacters.id,trainerId)).for('update');
  if (!trainer) throw new ApiError(409,'Campaign trainer is unavailable.');
  const profile=adventureTrainerProfile(trainer.skillProfile);
  const {rows:[previous]}=await tx.execute<{anchor_level:number;earned_xp:string;table_version:string}>(sql`
    select anchor_level,earned_xp,table_version from campaign_trainer_progression
    where campaign_id=${campaignId} and trainer_id=${trainerId} for update`);
  if (previous&&previous.table_version!==rules.version) throw new ApiError(409,'The trainer progression table changed.');
  const before=profile.level;
  const anchor=previous?.anchor_level??before;
  const earned=Number(previous?.earned_xp??0)+xp;
  const after=levelAfterAward(anchor,earned,before,rules.trainer.thresholds);
  await tx.execute(sql`insert into campaign_trainer_progression(campaign_id,trainer_id,anchor_level,earned_xp,table_version)
    values (${campaignId},${trainerId},${anchor},${earned},${rules.version})
    on conflict (campaign_id,trainer_id) do update set earned_xp=excluded.earned_xp,revision=campaign_trainer_progression.revision+1`);
  if (after!==before) await tx.update(campaignCharacters).set({skillProfile:{...profile,level:after},updatedAt:new Date()})
    .where(eq(campaignCharacters.id,trainerId));
  for (const level of rules.trainer.skillChoiceLevels.filter(value=>before<value&&value<=after)) {
    await offer(tx,campaignId,trainerId,null,'trainer-skill',level,
      Object.keys(trainerSkillAbilities).filter(skill=>!profile.proficiencies.includes(skill as keyof typeof trainerSkillAbilities)),rules.version);
  }
  return {before,after};
}

type Choice = { offerId:string;expectedRevision:number;option:string|null;replacement?:string;points?:Partial<Record<AbilityKey,number>> };
type StoredOffer = {
  id:string;kind:OfferKind;pokemon_id:string|null;trigger_level:number;revision:number;status:string;
  options:string[];table_version:string;details:Record<string,unknown>;
};

export function resolveAdvancement(user:string,campaignId:string,choice:Choice) {
  return db.transaction(async tx=>{
    const access=await lockedProgressionAccess(tx,campaignId,user);
    if (!access.membership.isPlayer) throw new ApiError(403,'Trainer permission required.');
    const [trainer]=await tx.select().from(campaignCharacters).where(eq(campaignCharacters.memberId,access.membership.id)).for('update');
    if (!trainer) throw new ApiError(404,'Advancement offer not found.');
    const {rows:[saved]}=await tx.execute<StoredOffer>(sql`select id,kind,pokemon_id,trigger_level,revision,status,options,table_version,details
      from campaign_advancement_offers where campaign_id=${campaignId} and trainer_id=${trainer.id} and id=${choice.offerId} for update`);
    if (!saved) throw new ApiError(404,'Advancement offer not found.');
    if (saved.status!=='pending'||saved.revision!==choice.expectedRevision) throw new ApiError(409,'The advancement offer changed.');
    const rules=availableProgressionRules();
    if (!rules || rules.version!==saved.table_version) throw new ApiError(409,'The advancement rule table is unavailable.');
    if (choice.option&&!saved.options.includes(choice.option)) throw new ApiError(400,'Choose an option from this offer.');

    if (choice.option&&saved.kind==='trainer-skill') {
      const profile=adventureTrainerProfile(trainer.skillProfile);
      const next=trainerSkillProfileInput.safeParse({...profile,proficiencies:[...profile.proficiencies,choice.option]});
      if (!rules.trainer || !next.success) throw new ApiError(409,'Choose a skill your trainer has not already learned.');
      await tx.update(campaignCharacters).set({skillProfile:next.data,updatedAt:new Date()}).where(eq(campaignCharacters.id,trainer.id));
      await tx.execute(sql`update campaign_trainer_progression set revision=revision+1
        where campaign_id=${campaignId} and trainer_id=${trainer.id}`);
    } else if (choice.option&&saved.pokemon_id) {
      await assertPokemonFree(tx,campaignId,[saved.pokemon_id]);
      const row=await ownedPokemon(tx,trainer.id,saved.pokemon_id);
      const changed=saved.kind==='evolution'?applyEvolution(row,saved,choice.option,choice.points)
        : {name:row.name,number:row.number,data:learnMove(row,saved,choice.option,choice.replacement)};
      await tx.update(campaignPokemon).set({...changed,updatedAt:new Date()}).where(eq(campaignPokemon.id,row.id));
      await tx.execute(sql`update campaign_pokemon_progression set revision=revision+1
        where campaign_id=${campaignId} and pokemon_id=${row.id}`);
      if (saved.kind==='evolution') {
        const eligible=new Set(gameData().getLearnableMoves(choice.option,saved.trigger_level).flatMap(entry=>
          entry.kind==='defined'&&supportedBattleMoves().includes(entry.move.id)?[entry.move.id]:[]));
        const {rows:[move]}=await tx.execute<{options:string[]}>(sql`select options from campaign_advancement_offers where
          campaign_id=${campaignId} and pokemon_id=${row.id} and kind='move' and status='pending' and trigger_level=${saved.trigger_level}`);
        if (move) {
          const known=new Set((changed.data.selected_moves??[]).map(moveId));
          const options=[...eligible].filter(id=>!known.has(id));
          await tx.execute(sql`update campaign_advancement_offers set options=${JSON.stringify(options)}::jsonb,
            status=${options.length?'pending':'superseded'},revision=revision+1
            where campaign_id=${campaignId} and pokemon_id=${row.id} and kind='move' and status='pending' and trigger_level=${saved.trigger_level}`);
        }
      }
    }

    const status=choice.option?'accepted':'declined';
    await tx.execute(sql`update campaign_advancement_offers set revision=revision+1,status=${status},
      details=details||${JSON.stringify({choice:choice.option,points:choice.points,replacement:choice.replacement})}::jsonb
      where campaign_id=${campaignId} and id=${saved.id}`);
    return {status,revision:saved.revision+1};
  });
}

function learnMove(row:PokemonRow,offer:StoredOffer,option:string,replacement?:string):PokemonData {
  const registry=gameData();
  const entry=registry.getMove(option);
  const species=registry.getSpecies(canonicalId(row.name));
  if (!entry||!species||!species.learnset.some(move=>move.moveId===option&&move.minimumLevel<=offer.trigger_level)
    ||!supportedBattleMoves().includes(entry.id)) throw new ApiError(409,'This move is unavailable for the Pokémon.');
  const known=row.data.selected_moves??[];
  if (known.some(name=>moveId(name)===option)) throw new ApiError(409,'This Pokémon already knows that move.');
  if (known.length>=4&&!known.some(name=>moveId(name)===replacement)) throw new ApiError(400,'Choose a known move to replace.');
  return {...row.data,selected_moves:[...known.filter(name=>moveId(name)!==replacement),entry.name]};
}

function applyEvolution(row:PokemonRow,saved:StoredOffer,targetId:string,points:Choice['points']) {
  const registry=gameData();
  const species=registry.getSpecies(canonicalId(row.name));
  const target=registry.getSpecies(targetId);
  const evolution=species?.evolutions.find(entry=>entry.targetSpeciesId===targetId);
  const level=currentLevel(row);
  if (!target||level!==saved.trigger_level||evolution?.requirement.kind!=='level'||level<evolution.requirement.minimum
    ||target.hitDie.kind!=='die'||level<target.baseLevel) throw new ApiError(409,'This evolution needs a new eligible level or an approved special rule.');
  const selectedAbility=row.data.selected_ability;
  if (selectedAbility&&!registry.getSpeciesAbility(target.id,canonicalId(selectedAbility.split(':')[0])))
    throw new ApiError(409,'This evolution needs an approved ability replacement.');
  const budget=ABILITY_KEYS.reduce((sum,key)=>sum+(points?.[key]??0),0);
  if (budget!==evolution.abilityScorePoints) throw new ApiError(400,'Allocate all '+evolution.abilityScorePoints+' evolution points.');
  const stats=Object.fromEntries(ABILITY_KEYS.map(key=>{
    const before=Number(row.data.stats[key]?.value);
    const delta=points?.[key]??0;
    if (!Number.isInteger(before)||before<1||delta>0&&before+delta>Math.min(20,target.abilityScores[key]+4))
      throw new ApiError(400,'Evolution ability score limit exceeded.');
    return [key,{value:before+delta}];
  }));
  const {method,seed,originalLevelGain}=saved.details;
  if ((method!=='average'&&method!=='roll'&&method!=='maximum') || typeof seed!=='number'||typeof originalLevelGain!=='number')
    throw new ApiError(409,'Evolution growth evidence is unavailable.');
  const con=Number(row.data.stats.con?.value);
  const replacementGain=growthAcrossLevels(target,con,level-1,level,method,seed)??originalLevelGain;
  const hpChange=getEvolutionHpBonus(level)+replacementGain-originalLevelGain+getConstitutionHpAdjustment(level,con,stats.con.value);
  const newMax=row.data.hit_points+hpChange;
  if (newMax<1) throw new ApiError(409,'Evolution HP requires review.');
  const hp=row.data.current_hit_points??row.data.hit_points;
  const evolved=speciesData(targetId);
  return {...evolved,data:{...evolved.data,given_name:row.data.given_name,selected_ability:selectedAbility,
    selected_moves:row.data.selected_moves,captured_conditions:row.data.captured_conditions,current_level:level,stats,hit_points:newMax,
    current_hit_points:hp===0?0:Math.max(1,Math.min(newMax,hp+hpChange))}};
}
