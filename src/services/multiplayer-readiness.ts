import { sql } from 'drizzle-orm';
import type { AdventureTx } from './adventure-store';
import { appendAdventureEvent } from './adventure-store';

export async function clearEncounterReadiness(tx:AdventureTx,campaignId:string,memberId:string,userId?:string){
 await tx.execute(sql`update campaign_encounters set lobby=jsonb_set(lobby,'{ready}',coalesce(lobby->'ready','{}'::jsonb)-${memberId}) where campaign_id=${campaignId} and lobby is not null`);
 if(userId) await appendAdventureEvent(tx,campaignId,userId,'lobby-unready',{memberId,reason:'membership-reset'});
}
