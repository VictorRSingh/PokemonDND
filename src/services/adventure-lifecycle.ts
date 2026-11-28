import { randomBytes } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { campaigns, campaignEncounters } from '@/db/schema/campaigns';
import { ApiError } from '@/lib/game-api';
import type { LifecycleInput } from '@/lib/adventure-input';
import { campaignPermissions } from './campaign-permissions';
import { recordAdventureTrainer } from './adventure-trainers';
import { initializeProgress, writeAdventure, type AdventureTx } from './adventure-store';
import { campaignStartState, inspectCampaignStart, markCampaignStarted } from './campaign-start';

type DefinitionHeader = { id:string; entry_scene:string; title:string };

async function requireClearBattles(tx: AdventureTx,id: string) {
  const [battle]=await tx.select({id:campaignEncounters.id}).from(campaignEncounters)
    .where(and(eq(campaignEncounters.campaignId,id),inArray(campaignEncounters.status,['active','paused']))).limit(1);
  if(battle)throw new ApiError(409,'Resolve active or paused battles before this transition.');
}

export function lifecycleCommand(id: string,user: string,input: LifecycleInput) {
  return writeAdventure(id,user,'lifecycle',input,async(tx,access,progress)=>{
    const {campaign}=access;
    const permissions=campaignPermissions(access);
    const command=input.command;
    if(!permissions.owner&&!permissions.dm)throw new ApiError(403,'Campaign manager permission required.');
    if(!permissions.owner&&['complete','archive','reconcile-legacy-start'].includes(command.kind)) {
      throw new ApiError(403,'Campaign owner permission required.');
    }
    if(command.kind==='trainer-profile'){
      if(campaign.status!=='active')throw new ApiError(409,'Campaign must be active to record trainer skills.');
      await recordAdventureTrainer(tx,id,command.trainerId,command.profile);
      return {kind:'trainer-profile-recorded',detail:{trainerId:command.trainerId}};
    }
    if(command.kind==='reconcile-legacy-start'){
      if(campaign.startedAt||campaign.status==='archived')throw new ApiError(409,'This campaign already has a final start disposition.');
      const evidence=await inspectCampaignStart(tx,campaign);
      if(evidence.state==='legacy-started'&&command.disposition==='pre-game') {
        throw new ApiError(409,'Confirmed prior battle play cannot be marked as pre-game.');
      }
      await initializeProgress(tx,id);
      await tx.execute(sql`update campaign_progress set start_disposition=${command.disposition} where campaign_id=${id}`);
      return {kind:'legacy-start-reconciled',detail:{disposition:command.disposition,reason:command.reason,evidence}};
    }
    if(command.kind==='begin'){
      if(campaign.status!=='active')throw new ApiError(409,'Campaign must be active to begin an adventure.');
      await requireClearBattles(tx,id);
      const active=await tx.execute(sql`select 1 from adventure_runs where campaign_id=${id} and status='running'`);
      if(active.rows.length)throw new ApiError(409,'Finish the current adventure before beginning another.');
      const {rows:[definition]}=await tx.execute<DefinitionHeader>(sql`
        select id,entry_scene,title from adventure_definitions where campaign_id=${id} and id=${command.definitionId}
      `);
      if(!definition)throw new ApiError(404,'Adventure definition not found.');
      const startedAt=await markCampaignStarted(tx,campaign);
      const {rows:[run]}=await tx.execute<{id:string}>(sql`
        insert into adventure_runs (campaign_id,definition_id,seed)
        values (${id},${definition.id},${randomBytes(32).toString('hex')}) returning id
      `);
      const {rows:[visit]}=await tx.execute<{id:string}>(sql`
        insert into adventure_visits (run_id,definition_id,scene_key,ordinal)
        values (${run.id},${definition.id},${definition.entry_scene},1) returning id
      `);
      await tx.execute(sql`insert into adventure_objective_progress (run_id,definition_id,objective_key)
        select ${run.id},definition_id,key from adventure_objectives where definition_id=${definition.id}`);
      await initializeProgress(tx,id);
      await tx.execute(sql`update campaign_progress set run_id=${run.id},visit_id=${visit.id} where campaign_id=${id}`);
      return {kind:'adventure-begun',detail:{runId:run.id,title:definition.title,startedAt},result:{runId:run.id,visitId:visit.id}};
    }
    if(command.kind==='pause'){
      const start=await campaignStartState(tx,campaign);
      if(campaign.status!=='active'||start==='pre-game'||start==='review')throw new ApiError(409,'Only an active, started campaign can pause.');
    }
    if(command.kind==='resume'){
      if(campaign.status!=='paused')throw new ApiError(409,'Campaign is not paused.');
      if(await campaignStartState(tx,campaign)==='review')throw new ApiError(409,'Resolve the legacy start evidence before resuming.');
    }
    if(command.kind==='complete'){
      const start=await campaignStartState(tx,campaign);
      if(campaign.status!=='active'||start==='pre-game'||start==='review')throw new ApiError(409,'Only an active, started campaign can complete.');
      await requireClearBattles(tx,id);
      if(progress.run_id){
        const {rows}=await tx.execute<{status:string}>(sql`select status from adventure_runs where id=${progress.run_id} and campaign_id=${id}`);
        if(rows[0]?.status==='running')throw new ApiError(409,'Finish the current adventure before completing this campaign.');
      }
    }
    if(command.kind==='archive'&&campaign.status!=='completed')throw new ApiError(409,'Complete the campaign before archiving.');
    const status={pause:'paused',resume:'active',complete:'completed',archive:'archived'} as const;
    await tx.update(campaigns).set({status:status[command.kind],updatedAt:sql`statement_timestamp()`}).where(eq(campaigns.id,id));
    return {kind:'campaign-'+command.kind,detail:{status:status[command.kind]}};
  });
}
