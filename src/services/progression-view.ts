import { and,eq,sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaignCharacters,campaignPokemon } from '@/db/schema/campaigns';
import { campaignPermissions, requireCampaignMember } from './campaign-permissions';
import { readProgressionPolicy,progressionSchemaReady } from './progression-policy';
import {gameData} from './game-data';
import {handbookPokemonThresholds} from '@/engine/core/progression-rewards';
import { readTravellingTeam } from './travelling-team';

export function getProgressionView(user:string,campaignId:string) {
  return db.transaction(async tx => {
    await tx.execute(sql`select id from campaigns where id=${campaignId} for share`);
    const access=await requireCampaignMember(user,campaignId,tx);
    const {owner,dm,player}=campaignPermissions(access);
    const {campaign,membership}=access;
    const revision=campaign.settings.progressionRevision;
    const common={schemaReady:await progressionSchemaReady(tx),canManagePolicy:owner,canReviewImports:owner||dm,active:campaign.status==='active',
      importPolicy:campaign.settings.characterImportPolicy};
    if (!revision) return {...common,policy:null,collection:[],team:null,imports:[],trainer:null,xp:[],offers:[]};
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
    const xp=trainer?(await tx.execute<{pokemon_id:string;name:string;level:number;anchor_level:number;earned_xp:string}>(sql`
      select p.id as pokemon_id,p.name,coalesce((p.data->>'current_level')::int,(p.data->>'level')::int) as level,
      coalesce(a.anchor_level,(p.data->>'current_level')::int,(p.data->>'level')::int) as anchor_level,coalesce(a.earned_xp,0)::text as earned_xp
      from campaign_pokemon p left join campaign_pokemon_progression a on a.campaign_id=p.campaign_id and a.pokemon_id=p.id
      where p.campaign_id=${campaignId} and p.character_id=${trainer.id} order by p.name,p.id`)).rows.map(r=>({...r,total:handbookPokemonThresholds[r.anchor_level-1]+Number(r.earned_xp),next:handbookPokemonThresholds[r.level]??null})):[];
    const offers=trainer?(await tx.execute<{id:string;kind:'evolution'|'move'|'trainer-skill';pokemon_id:string|null;trigger_level:number;revision:number;options:string[]}>(sql`
      select id,kind,pokemon_id,trigger_level,revision,options from campaign_advancement_offers where campaign_id=${campaignId} and trainer_id=${trainer.id} and status='pending' order by trigger_level,id`)).rows.map(o=>({...o,points:Object.fromEntries(o.options.map(key=>[key,gameData().getSpecies(collection.find(p=>p.id===o.pokemon_id)?.name??'')?.evolutions.find(e=>e.targetSpeciesId===key)?.abilityScorePoints??0]))})): [];
    return {...common,policy,collection,team,imports,xp,offers,trainer:trainer ?? null};
  });
}
export type ProgressionView = Awaited<ReturnType<typeof getProgressionView>>;
