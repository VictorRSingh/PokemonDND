import {eq} from 'drizzle-orm';
import {db} from '@/db';
import {campaignEncounterHistory as history,campaignEncounterEvents as events,campaignEncounters as encounters} from '@/db/schema/campaigns';
import {isV2Combat} from './encounter-model';
import {authoritativeSummary} from '@/engine/core/persistent-history';
type Tx=Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function recordCompletion(tx:Tx,row:typeof encounters.$inferSelect,round:number,actor:string){
 if(row.status!=='completed')return;
 const log=await tx.select({kind:events.kind,details:events.details}).from(events).where(eq(events.encounterId,row.id)).orderBy(events.version);
 const state=row.state;
 const base=authoritativeSummary(state,round,log);
 const summary=isV2Combat(state)?{...base,modelVersion:2,teams:state.teams,
  participants:base.participants.map((participant,index)=>({...participant,teamId:state.combatants[index].teamId}))}:base;
 await tx.insert(history).values({id:row.id,campaignId:row.campaignId,recordedBy:actor,summary,source:'authoritative'}).onConflictDoUpdate({target:history.id,set:{recordedBy:actor,summary,source:'authoritative'},setWhere:eq(history.campaignId,row.campaignId)});
}
