import { createHash } from 'node:crypto';
import { and, eq, lt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { adventureEvents, campaignProgress } from '@/db/schema/adventures';
import { ApiError } from '@/lib/game-api';
import { requireCampaignMember, type CampaignAccess } from './campaign-permissions';

export type AdventureTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type AdventureReader = Pick<typeof db,'select'>;
type AdventureWriter = Pick<typeof db,'insert'|'update'>;
export type AdventureProgress = {
  revision: number;
  start_disposition: 'prior-play' | 'pre-game' | null;
  run_id: string | null;
  visit_id: string | null;
};
export type WriteEnvelope = { commandId: string; expectedRevision: number };
type EventDetail = Record<string, unknown>;

export async function readProgress(tx: AdventureReader, id: string): Promise<AdventureProgress> {
  const [progress] = await tx.select({ revision:campaignProgress.revision, start_disposition:campaignProgress.startDisposition,
    run_id:campaignProgress.runId, visit_id:campaignProgress.visitId }).from(campaignProgress).where(eq(campaignProgress.campaignId,id));
  return progress ?? { revision:0, start_disposition:null, run_id:null, visit_id:null };
}

export async function initializeProgress(tx: AdventureWriter, id: string) {
  await tx.insert(campaignProgress).values({campaignId:id}).onConflictDoNothing();
}

export async function appendAdventureEvent(tx: AdventureWriter, id: string, user: string, kind: string, detail: EventDetail) {
  await initializeProgress(tx,id);
  const [saved] = await tx.update(campaignProgress).set({revision:sql`${campaignProgress.revision}+1`})
    .where(and(eq(campaignProgress.campaignId,id),lt(campaignProgress.revision,2147483647)))
    .returning({revision:campaignProgress.revision});
  if (!saved) throw new ApiError(409,'Adventure revision limit reached.');
  await tx.insert(adventureEvents).values({campaignId:id,revision:saved.revision,actorId:user,kind,detail});
  return saved.revision;
}

function commandFingerprint(value: unknown) {
  const canonical = JSON.stringify(value,(_key,entry) => entry && typeof entry==='object' && !Array.isArray(entry)
    ? Object.fromEntries(Object.keys(entry).sort().map(key=>[key,entry[key]])) : entry);
  return createHash('sha256').update(canonical).digest('hex');
}

export async function writeAdventure(
  id: string, user: string, operation: string, input: WriteEnvelope,
  apply: (tx: AdventureTx, access: CampaignAccess, progress: AdventureProgress) => Promise<{kind:string;detail:EventDetail;result?:EventDetail}>,
) {
  return db.transaction(async tx => {
    await tx.execute(sql`select id from campaigns where id=${id} for update`);
    const access=await requireCampaignMember(user,id,tx);
    const fingerprint=commandFingerprint({operation,input});
    const {rows}=await tx.execute<{fingerprint:string; result:EventDetail}>(sql`
      select fingerprint,result from adventure_receipts where campaign_id=${id} and actor_id=${user} and command_id=${input.commandId}
    `);
    if(rows[0]){
      if(rows[0].fingerprint!==fingerprint)throw new ApiError(409,'Command ID was already used for different input.');
      return rows[0].result;
    }
    const progress=await readProgress(tx,id);
    if(progress.revision!==input.expectedRevision)throw new ApiError(409,'Adventure changed. Refresh before submitting another action.');
    const {kind,detail,result}=await apply(tx,access,progress);
    const revision=await appendAdventureEvent(tx,id,user,kind,detail);
    const receipt={revision,kind,...result};
    await tx.execute(sql`insert into adventure_receipts (campaign_id,actor_id,command_id,fingerprint,result)
      values (${id},${user},${input.commandId},${fingerprint},${JSON.stringify(receipt)}::jsonb)`);
    return receipt;
  });
}
