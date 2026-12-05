import { sql } from 'drizzle-orm';
import { validateEncounterPool } from '@/engine/core/adventure-encounter';
import { gameData } from './game-data';
import { adventureInput, adventureTemplates } from '@/engine/core/adventure';
import type { DefinitionInput } from '@/lib/adventure-input';
import { ApiError } from '@/lib/game-api';
import { writeAdventure,type AdventureTx } from './adventure-store';
import { campaignPermissions } from './campaign-permissions';

export function publishAdventure(id: string,user: string,input: DefinitionInput) {
  return writeAdventure(id,user,'publish',input,async(tx,access)=>{
    const permissions=campaignPermissions(access);
    if(!permissions.owner&&!permissions.dm)throw new ApiError(403,'Campaign manager permission required.');
    if(access.campaign.status!=='active')throw new ApiError(409,'Campaign must be active to publish a region.');
    const template='template' in input;
    const definition=template?adventureInput.parse({...adventureTemplates[input.template],
      mode:input.mode??adventureTemplates[input.template].mode}):input.definition;
    if(access.campaign.settings.storyVersion)throw new ApiError(403,'Official story chapters are published by the game.');
    const published=await storeAdventureDefinition(tx,id,definition,template);
    return {kind:'adventure-published',detail:{definitionId:published.id,title:definition.title},result:{definitionId:published.id}};
  });
}

/** Caller holds the campaign lock and has authorized the definition. */
export async function storeAdventureDefinition(tx:AdventureTx,id:string,definition:ReturnType<typeof adventureInput.parse>,template:boolean){
    for(const scene of definition.scenes){
      for(const choice of scene.choices){
        if(choice.kind!=='encounter')continue;
        try{validateEncounterPool(choice.template,gameData());}
        catch(error){throw new ApiError(400,error instanceof Error?error.message:'Invalid encounter pool.');}
      }
    }
    let chapterId:string|null=null;
    if(definition.chapter){
      if('id' in definition.chapter){
        const chapter=await tx.execute(sql`select 1 from adventure_chapters where campaign_id=${id} and id=${definition.chapter.id}`);
        if(!chapter.rows.length)throw new ApiError(404,'Chapter not found.');
        chapterId=definition.chapter.id;
      }else{
        const {rows:[chapter]}=await tx.execute<{id:string}>(sql`insert into adventure_chapters (campaign_id,title,position)
          select ${id},${definition.chapter.title},coalesce(max(position)+1,0) from adventure_chapters where campaign_id=${id} returning id`);
        chapterId=chapter.id;
      }
    }
    const {rows:[region]}=await tx.execute<{id:string}>(sql`insert into adventure_regions(campaign_id,title,source)
      values (${id},${definition.region.title},${template?'bellwater':'custom'}) returning id`);
    for(const location of definition.region.locations){
      await tx.execute(sql`insert into adventure_locations(region_id,key,name,description)
        values (${region.id},${location.key},${location.name},${location.description})`);
    }
    for(const edge of definition.region.connections){
      await tx.execute(sql`insert into adventure_connections(region_id,key,origin,destination)
        values (${region.id},${edge.key},${edge.from},${edge.to})`);
    }
    const {rows:[published]}=await tx.execute<{id:string}>(sql`
      insert into adventure_definitions(campaign_id,region_id,chapter_id,title,mode,entry_scene)
        values (${id},${region.id},${chapterId},${definition.title},${definition.mode},${definition.entry}) returning id
    `);
    for(const scene of definition.scenes){
      await tx.execute(sql`insert into adventure_scenes(definition_id,region_id,key,location_key,title,narrative,choices)
        values (${published.id},${region.id},${scene.key},${scene.location},${scene.title},${scene.narrative},${JSON.stringify(scene.choices)}::jsonb)`);
    }
    for(const objective of definition.objectives){
      await tx.execute(sql`insert into adventure_objectives(definition_id,key,title,required,depends_on)
        values (${published.id},${objective.key},${objective.title},${objective.required},${sql.param(objective.dependsOn)}::text[])`);
    }
    return published;
}
