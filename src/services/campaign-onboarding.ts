import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { campaignCharacters, campaignPokemon, campaignMembers } from '@/db/schema/campaigns';
import { characters, pokemon, type PokemonData } from '@/db/schema/game';
import { ApiError } from '@/lib/game-api';
import { supportedBattleMoves } from '@/engine/core/battle';
import { canonicalId } from '@/engine/data/normalize/pokemon';
import { campaignPermissions, type CampaignAccess } from './campaign-permissions';
import { gameData } from './game-data';
import { lockedProgressionAccess, readProgressionPolicy } from './progression-policy';
import { writeTravellingTeam } from './travelling-team';
import type { AdventureTx } from './adventure-store';
import type { PolicySnapshot } from '@/engine/core/progression-policy';

export async function readPersonalImport(tx: AdventureTx,user:string,sourceId:string) {
  const [source] = await tx.select().from(characters)
    .where(and(eq(characters.id,sourceId),eq(characters.userId,user))).for('share');
  if (!source) throw new ApiError(404,'Personal character not found');
  const roster = await tx.select().from(pokemon).where(eq(pokemon.characterId,sourceId)).orderBy(pokemon.id).for('share');
  return {source,roster};
}
type ImportSource = Awaited<ReturnType<typeof readPersonalImport>>;

export async function copyCampaignTrainer(tx: AdventureTx,memberId:string,{source,roster}:ImportSource) {
  const [character] = await tx.insert(campaignCharacters)
    .values({memberId,name:source.name,sourceCharacterId:source.id}).returning();
  const copies = roster.length ? await tx.insert(campaignPokemon).values(roster.map(row=>({
    characterId:character.id,name:row.name,number:row.number,data:row.data,
  }))).returning() : [];
  return {character,pokemon:copies};
}

function importDigest({source,roster}:ImportSource) {
  return createHash('sha256').update(JSON.stringify([source.id,source.name,roster.map(row=>
    [row.id,row.name,row.number,row.data])])).digest('hex');
}

function requireRestrictedImport(policy: PolicySnapshot, roster: ImportSource['roster']) {
  const rule = policy.settings.restrictedImport;
  const registry = gameData();
  if (!rule || roster.length > rule.maximumPokemon || roster.some(row=>{
    const species = registry.getSpecies(canonicalId(row.name));
    const level = row.data.current_level ?? row.data.level;
    return !species || species.number !== row.number || !Number.isInteger(level)
      || level < species.baseLevel || level > rule.maximumLevel || !rule.allowedSpecies.includes(species.id);
  })) throw new ApiError(403,'The imported collection does not meet this campaign’s species, level and size limits.');
}

export async function importCampaignTrainer(tx: AdventureTx,access:CampaignAccess,user:string,sourceId:string) {
  const {campaign,membership} = access;
  const mode = campaign.settings.characterImportPolicy;
  const revision = campaign.settings.progressionRevision;
  if (mode === 'fresh_start' || (mode !== 'unrestricted' && !revision))
    throw new ApiError(403,'Character import is not available under this campaign policy');
  const source = await readPersonalImport(tx,user,sourceId);
  if (mode === 'unrestricted') return copyCampaignTrainer(tx,membership.id,source);
  const policy = await readProgressionPolicy(tx,campaign.id,revision!);
  if (mode === 'restricted') {
    requireRestrictedImport(policy,source.roster);
    return copyCampaignTrainer(tx,membership.id,source);
  }
  if (campaign.dmMode === 'automated') throw new ApiError(409,'A human or assisted GM must review this request.');
  const digest = importDigest(source);
  const {rows:[prior]} = await tx.execute<{id:string;source_digest:string}>(sql`
    select id,source_digest from campaign_import_requests where campaign_id=${campaign.id}
    and member_id=${membership.id} and status='pending'`);
  if (prior) {
    if (prior.source_digest !== digest) throw new ApiError(409,'Withdraw the other pending import before requesting a new one.');
    return {pendingImport:{id:prior.id}};
  }
  const {rows:[saved]} = await tx.execute<{id:string}>(sql`
    insert into campaign_import_requests(campaign_id,member_id,source_id,status,source_digest,character_name,collection_count,policy_revision)
    values (${campaign.id},${membership.id},${sourceId},'pending',${digest},${source.source.name},${source.roster.length},${policy.revision})
    returning id`);
  return {pendingImport:saved};
}

export function decideCampaignImport(user:string,campaignId:string,requestId:string,
  decision:'approve-import'|'decline-import'|'withdraw-import') {
  return db.transaction(async tx => {
    const access = await lockedProgressionAccess(tx,campaignId,user);
    const permissions = campaignPermissions(access);
    if (!access.campaign.settings.progressionRevision) throw new ApiError(409,'Campaign progression is disabled.');
    if (decision === 'withdraw-import' ? !permissions.player : !permissions.owner && !permissions.dm)
      throw new ApiError(403,'Import review permission required.');
    const {rows:[request]} = await tx.execute<{member_id:string;source_id:string|null;source_digest:string;status:string;policy_revision:number}>(sql`
      select member_id,source_id,source_digest,status,policy_revision from campaign_import_requests
      where campaign_id=${campaignId} and id=${requestId} for update`);
    if (!request || (decision === 'withdraw-import' && request.member_id !== access.membership.id))
      throw new ApiError(404,'Import request not found.');
    if (request.status !== 'pending') throw new ApiError(409,'This request has already been resolved.');
    if (decision === 'approve-import') {
      const campaign = access.campaign;
      if (campaign.settings.characterImportPolicy !== 'dm_approval' || campaign.dmMode === 'automated'
        || request.policy_revision !== campaign.settings.progressionRevision)
        throw new ApiError(409,'The import policy changed. Request a new review.');
      const [member] = await tx.select().from(campaignMembers)
        .where(and(eq(campaignMembers.campaignId,campaignId),eq(campaignMembers.id,request.member_id)));
      const [already] = await tx.select({id:campaignCharacters.id}).from(campaignCharacters).where(eq(campaignCharacters.memberId,request.member_id));
      if (!member?.isPlayer || member.status !== 'active' || already || !request.source_id)
        throw new ApiError(409,'The player or source no longer qualifies for import.');
      const source = await readPersonalImport(tx,member.userId,request.source_id);
      if (importDigest(source) !== request.source_digest)
        throw new ApiError(409,'The personal roster changed. Ask the player to withdraw and resubmit.');
      await copyCampaignTrainer(tx,member.id,source);
    }
    const status = decision === 'approve-import' ? 'accepted' : decision === 'decline-import' ? 'declined' : 'withdrawn';
    await tx.execute(sql`update campaign_import_requests set status=${status},resolved_by=${user}
      where campaign_id=${campaignId} and id=${requestId}`);
    return {status};
  });
}

export function speciesData(speciesId:string) {
  const registry = gameData();
  const species = registry.getSpecies(speciesId);
  if (!species || species.id !== speciesId) throw new ApiError(400,'Select a canonical Pokémon species.');
  // Ownership is independent of the automated combat subset. Retain defined starting moves,
  // prioritizing automated moves when equipping up to four. Struggle is already a battle fallback.
  const starting=registry.getLearnableMoves(species.id,species.baseLevel).flatMap(m=>m.kind==='defined'?[m.move]:[]);
  const automated=new Set(supportedBattleMoves());
  const equipped=[...starting.filter(m=>automated.has(m.id)),...starting.filter(m=>!automated.has(m.id))].slice(0,4);
  const moveName = (id:string) => registry.getMove(id)?.name ?? id;
  const moves: Record<string,string[]> = {};
  for (const move of species.learnset) if (registry.getMove(move.moveId))
    (moves[move.minimumLevel] ??= []).push(moveName(move.moveId));
  const data: PokemonData = {
    type:[...species.types],abilities:species.abilityIds.map(id=>registry.getAbility(id)?.name ?? id),
    hidden_ability:species.hiddenAbilityId ?? '',armor_class:species.armorClass,
    hit_points:species.baseHP,current_hit_points:null,level:species.baseLevel,current_level:null,
    evolution:species.evolutions[0]?.description ?? null,hit_dice:species.hitDie.kind === 'die' ? 'd'+species.hitDie.sides : species.hitDie.ruleId,
    speed:Object.entries(species.speed).map(([kind,feet])=>feet+' ft. '+kind),
    stats:Object.fromEntries(Object.entries(species.abilityScores).map(([ability,value])=>[ability,{value}])),
    moves,proficient_skills:[...species.proficientSkills],resistances:[...species.resistances],
    vulnerabilities:[...species.vulnerabilities],immunities:[...species.immunities],saving_throws:[...species.savingThrows],
    tm:[...species.tmIds],sr:String(species.speciesRating),starting_moves:moves[species.baseLevel] ?? [],
    selected_moves:equipped.map(move=>move.name),
    image:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/'+species.number+'.png',
  };
  return {name:species.name,number:species.number,data};
}

export async function grantStarter(tx:AdventureTx,access:CampaignAccess,trainerId:string,speciesId:string) {
  const {campaign} = access;
  const revision = campaign.settings.progressionRevision;
  if (!revision) throw new ApiError(409,'Campaign progression is disabled.');
  const policy = await readProgressionPolicy(tx,campaign.id,revision);
  if (!policy.settings.starters.includes(speciesId)) throw new ApiError(403,'Choose a starter offered by the campaign owner.');
  const {rows} = await tx.execute(sql`select 1 from campaign_starter_claims where campaign_id=${campaign.id} and trainer_id=${trainerId}`);
  if (rows.length) throw new ApiError(409,'This trainer has already received a starter.');
  const [existing] = await tx.select({id:campaignPokemon.id}).from(campaignPokemon).where(eq(campaignPokemon.characterId,trainerId)).limit(1);
  if (existing) throw new ApiError(409,'Only a fresh empty campaign trainer can receive a starter.');
  const [saved] = await tx.insert(campaignPokemon).values({characterId:trainerId,...speciesData(speciesId)}).returning();
  await tx.execute(sql`insert into campaign_starter_claims(campaign_id,trainer_id,pokemon_id,policy_revision)
    values (${campaign.id},${trainerId},${saved.id},${revision})`);
  await writeTravellingTeam(tx,campaign.id,trainerId,0,[saved.id,null,null,null,null,null]);
  return saved;
}

export function selectCampaignStarter(user:string,campaignId:string,speciesId:string) {
  return db.transaction(async tx => {
    const access = await lockedProgressionAccess(tx,campaignId,user);
    if (!access.membership.isPlayer) throw new ApiError(403,'Trainer permission required.');
    const [trainer] = await tx.select().from(campaignCharacters).where(eq(campaignCharacters.memberId,access.membership.id));
    if (!trainer || trainer.sourceCharacterId) throw new ApiError(409,'A fresh campaign trainer is required.');
    return grantStarter(tx,access,trainer.id,speciesId);
  });
}
