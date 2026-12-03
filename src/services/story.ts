import {db} from '@/db';
import {sql} from 'drizzle-orm';
import {campaigns,campaignMembers,campaignCharacters,defaultCampaignSettings} from '@/db/schema/campaigns';
import {ApiError} from '@/lib/game-api';
import {progressionPolicyInput} from '@/engine/core/progression-policy';
import {availableProgressionRules} from '@/engine/core/progression-rewards';
import {progressionSchemaReady} from './progression-policy';
import {economyReady} from './capture-inventory';
import {grantStarter} from './campaign-onboarding';
import {adventureInput,adventureTemplates} from '@/engine/core/adventure';
import {storeAdventureDefinition} from './adventure-authoring';
import {startAdventureRun} from './adventure-lifecycle';
import {initializeProgress,appendAdventureEvent} from './adventure-store';
import type {StoryStarter} from '@/lib/story';
import {eligibleStoryStarters} from '@/engine/core/story-starters';
import {gameData} from './game-data';
export function storyStarterCatalog():StoryStarter[]{return eligibleStoryStarters(gameData()).map(s=>({id:s.id,number:s.number,name:s.name,types:s.types,rating:s.speciesRating,hp:s.baseHP,ac:s.armorClass})).sort((a,b)=>a.number-b.number||a.name.localeCompare(b.name));}

export function createStory(user:string,input:{requestId:string;name:string;trainer:string;starter:string}){
 return db.transaction(async tx=>{
  if(!storyStarterCatalog().some(s=>s.id===input.starter))throw new ApiError(400,'Choose an offered starter.');
  if(!await progressionSchemaReady(tx)||!await economyReady(tx))throw new ApiError(409,'Story mode requires the progression and economy migrations.');
  const rules=availableProgressionRules();if(!rules?.pokemon)throw new ApiError(409,'Verified advancement rules unavailable.');
  const settings={...defaultCampaignSettings,storyVersion:'bellwater-v1' as const,progressionRevision:1,characterImportPolicy:'fresh_start' as const,allowLateJoin:false,allowPlayerInvites:false,allowPlayerEncounterCreation:false};
  const [campaign]=await tx.insert(campaigns).values({id:input.requestId,ownerId:user,name:input.name,description:'Original story campaign',playMode:'solo',experienceType:'adventure',dmMode:'automated',settings}).onConflictDoNothing().returning();
  if(!campaign){
   const {rows:[prior]}=await tx.execute<{detail:{name:string;trainer:string;starter:string}}>(sql`select e.detail from adventure_events e join campaigns c on c.id=e.campaign_id where c.id=${input.requestId} and c.owner_id=${user} and c.settings->>'storyVersion'='bellwater-v1' and e.kind='story-created'`);
   if(!prior||prior.detail.name!==input.name||prior.detail.trainer!==input.trainer||prior.detail.starter!==input.starter)throw new ApiError(409,'Story creation request already used.');
   return {campaignId:input.requestId};
  }
  const [membership]=await tx.insert(campaignMembers).values({campaignId:campaign.id,userId:user,isPlayer:true,isDm:false}).returning();
  await initializeProgress(tx,campaign.id);
  const policy=progressionPolicyInput.parse({starters:[input.starter],persistentResources:{hp:true,pp:false,status:false}});
  await tx.execute(sql`insert into campaign_progression_policies(campaign_id,revision,contract_version,settings,created_by) values (${campaign.id},1,1,${JSON.stringify({policy,rules:rules.version})}::jsonb,${user})`);
  const [trainer]=await tx.insert(campaignCharacters).values({memberId:membership.id,name:input.trainer}).returning();
  const starter=await grantStarter(tx,{campaign,membership},trainer.id,input.starter);
  await tx.execute(sql`insert into campaign_capture_bags(trainer_id,pokeball) values (${trainer.id},5)`);
  const definition=adventureInput.parse({...adventureTemplates['bellwater-world'],chapter:{title:'Chapter 1: The Bellwater Expedition'}});
  const published=await storeAdventureDefinition(tx,campaign.id,definition,true);
  const {run}=await startAdventureRun(tx,campaign,{id:published.id,title:definition.title,entry_scene:definition.entry});
  await appendAdventureEvent(tx,campaign.id,user,'story-created',{name:input.name,trainer:input.trainer,starter:input.starter,pokemonId:starter.id,chapter:1,runId:run.id});
  await appendAdventureEvent(tx,campaign.id,user,'adventure-begun',{runId:run.id,title:definition.title});
  return {campaignId:campaign.id};
 });
}
