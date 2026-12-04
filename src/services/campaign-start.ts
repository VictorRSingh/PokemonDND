import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaigns, campaignEncounters, campaignEncounterEvents } from '@/db/schema/campaigns';
import { ApiError } from '@/lib/game-api';
import { campaignInvitationBlock, type CampaignStartState } from '@/lib/campaign-invite-policy';
import { appendAdventureEvent, readProgress, type AdventureTx } from './adventure-store';
import { readEncounter } from './encounter-model';

type Campaign = typeof campaigns.$inferSelect;
type Reader = Pick<typeof db,'select'|'execute'>;

type StartEvidence = { state:CampaignStartState; confirmed:string[]; uncertain:string[] };

export async function inspectCampaignStart(tx: Reader, campaign: Campaign, exclude?: string): Promise<StartEvidence> {
  const confirmed:string[]=[];
  const uncertain:string[]=[];
  if(campaign.startedAt)return {state:'started',confirmed,uncertain};
  const progress=await readProgress(tx,campaign.id);
  const candidates=await tx.select({id:campaignEncounters.id,campaignId:campaignEncounters.campaignId,
    status:campaignEncounters.status,version:campaignEncounters.version,state:campaignEncounters.state,lobby:campaignEncounters.lobby,
    launched:sql<boolean>`exists (select 1 from ${campaignEncounterEvents}
      where ${campaignEncounterEvents.encounterId}=${campaignEncounters.id} and ${campaignEncounterEvents.kind}='start'
      and ${campaignEncounterEvents.version} between 1 and ${campaignEncounters.version})`})
    .from(campaignEncounters).where(and(eq(campaignEncounters.campaignId,campaign.id),inArray(campaignEncounters.status,['active','paused','completed'])));
  for(const row of candidates){
    if(row.id===exclude)continue;
    try {
      const snapshot=readEncounter(row);
      if(row.status==='active'||row.status==='paused'||row.launched||snapshot.initiative.length)confirmed.push(row.id);
      else if(snapshot.result?.kind!=='terminated')uncertain.push(row.id);
    } catch {
      uncertain.push(row.id);
    }
  }
  const state=confirmed.length||progress.start_disposition==='prior-play'?'legacy-started'
    :uncertain.length&&progress.start_disposition!=='pre-game'?'review':'pre-game';
  return {state,confirmed:confirmed.sort(),uncertain:uncertain.sort()};
}

export async function campaignStartState(tx: Reader,campaign: Campaign,exclude?: string) {
  return (await inspectCampaignStart(tx,campaign,exclude)).state;
}

export async function requireCampaignAdmission(tx: Reader,campaign: Campaign) {
  const startState=campaign.status==='active'&&!campaign.settings.allowLateJoin
    ? await campaignStartState(tx,campaign) : undefined;
  const reason=campaignInvitationBlock({...campaign,startState});
  if(reason)throw new ApiError(409,reason);
}

/** Caller holds the campaign row lock. A successful direct launch calls this before updating the battle row. */
export async function markCampaignStarted(tx: AdventureTx,campaign: Campaign,encounterId?: string) {
  const state=await campaignStartState(tx,campaign,encounterId);
  if(state==='review')throw new ApiError(409,'Resolve the campaign’s legacy start evidence before beginning gameplay.');
  if(state!=='pre-game')return null;
  if(campaign.playMode==='multiplayer'){
    const {rows:[count]}=await tx.execute<{total:number}>(sql`select count(*)::int as total from campaign_members where campaign_id=${campaign.id} and status='active' and is_player=true`);
    if(Number(count.total)<2)throw new ApiError(409,'Multiplayer requires at least two active players before starting.');
  }
  const [row]=await tx.update(campaigns).set({startedAt:sql`statement_timestamp()`,updatedAt:sql`statement_timestamp()`})
    .where(and(eq(campaigns.id,campaign.id),sql`${campaigns.startedAt} is null`)).returning({startedAt:campaigns.startedAt});
  return row?.startedAt?.toISOString() ?? null;
}

export async function recordDirectBattleStart(tx: AdventureTx,campaign: Campaign,user: string,encounterId: string) {
  if(campaign.startedAt)return;
  const startedAt=await markCampaignStarted(tx,campaign,encounterId);
  if(startedAt)await appendAdventureEvent(tx,campaign.id,user,'campaign-started',{encounterId,startedAt});
}
