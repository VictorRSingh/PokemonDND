import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaignCharacters, campaignEncounters, campaignPokemon } from '@/db/schema/campaigns';
import { ApiError } from '@/lib/game-api';
import { readEncounter } from './encounter-model';
import { lockedProgressionAccess } from './progression-policy';
import type { AdventureTx } from './adventure-store';

export async function readTravellingTeam(tx: AdventureTx, campaignId: string, trainerId: string) {
  const {rows} = await tx.execute<{revision:number;slot:number|null;pokemon_id:string|null}>(sql`
    select roster.revision,slot.slot,slot.pokemon_id from campaign_travelling_rosters roster
    left join campaign_team_slots slot using(campaign_id,trainer_id)
    where roster.campaign_id=${campaignId} and roster.trainer_id=${trainerId} order by slot.slot`);
  const slots: (string|null)[] = Array(6).fill(null);
  for (const row of rows) if (row.slot !== null) slots[row.slot-1] = row.pokemon_id;
  return {revision:rows[0]?.revision ?? 0,slots};
}

export async function assertPokemonFree(tx: AdventureTx, campaignId: string, pokemonIds: readonly string[], ownEncounter?: string) {
  if (!pokemonIds.length) return;
  const live = await tx.select().from(campaignEncounters).where(and(eq(campaignEncounters.campaignId,campaignId),
    inArray(campaignEncounters.status,['active','paused'])));
  const selected = new Set(pokemonIds);
  for (const row of live) {
    if (row.id === ownEncounter) continue;
    try {
      if (readEncounter(row).combatants.some(actor => actor.kind === 'pokemon' && selected.has(actor.id)))
        throw new ApiError(409,'A selected Pokémon is reserved by another active or paused encounter.');
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(409,'An existing encounter must be reviewed before changing the team.');
    }
  }
}

export async function writeTravellingTeam(tx: AdventureTx,campaignId:string,trainerId:string,expectedRevision:number,slots:readonly (string|null)[]) {
  const current = await readTravellingTeam(tx,campaignId,trainerId);
  if (current.revision !== expectedRevision || current.revision === 2147483647)
    throw new ApiError(409,'The travelling team changed. Refresh and try again.');
  const ids = slots.filter((id):id is string=>id !== null);
  if (slots.length !== 6 || new Set(ids).size !== ids.length) throw new ApiError(400,'Choose a Pokémon only once in the six slots.');
  if (ids.length) {
    const owned = await tx.select({id:campaignPokemon.id}).from(campaignPokemon)
      .where(and(eq(campaignPokemon.characterId,trainerId),inArray(campaignPokemon.id,ids)));
    if (owned.length !== ids.length) throw new ApiError(403,'Select Pokémon from your own campaign collection.');
  }
  const moved = slots.flatMap((id,index) => current.slots[index] === id ? [] :
    [id,current.slots[index]].filter((value):value is string=>value !== null));
  if (!moved.length) return current;
  await assertPokemonFree(tx,campaignId,moved);
  const revision = current.revision + 1;
  await tx.execute(sql`insert into campaign_travelling_rosters(campaign_id,trainer_id,revision) values
    (${campaignId},${trainerId},${revision}) on conflict (campaign_id,trainer_id) do update set revision=excluded.revision`);
  await tx.execute(sql`delete from campaign_team_slots where campaign_id=${campaignId} and trainer_id=${trainerId}`);
  for (const [index,id] of slots.entries()) if (id) {
    await tx.execute(sql`insert into campaign_team_slots(campaign_id,trainer_id,slot,pokemon_id)
      values (${campaignId},${trainerId},${index+1},${id})`);
  }
  return {revision,slots};
}

export function updateTravellingTeam(user:string,campaignId:string,expectedRevision:number,slots:readonly (string|null)[]) {
  return db.transaction(async tx => {
    const {campaign,membership}=await lockedProgressionAccess(tx,campaignId,user);
    if (!membership.isPlayer) throw new ApiError(403,'Trainer permission required.');
    if (!campaign.settings.progressionRevision) throw new ApiError(409,'Campaign progression is disabled.');
    const [trainer]=await tx.select({id:campaignCharacters.id}).from(campaignCharacters).where(eq(campaignCharacters.memberId,membership.id));
    if (!trainer) throw new ApiError(409,'Create your campaign trainer first.');
    return writeTravellingTeam(tx,campaignId,trainer.id,expectedRevision,slots);
  });
}
