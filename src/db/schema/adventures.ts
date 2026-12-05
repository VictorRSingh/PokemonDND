import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { SceneEntry } from '@/engine/core/adventure';
import { users } from './auth';
import { campaigns, campaignCharacters, campaignEncounters, campaignMembers, campaignPokemon } from './campaigns';

// The phase SQL is the migration authority, including the deferred definition-to-entry-scene constraint.
export const adventureChapters = pgTable('adventure_chapters', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id, { onDelete:'restrict' }),
  title: text('title').notNull(),
  position: integer('position').notNull(),
}, t => [
  unique().on(t.campaignId,t.id), unique().on(t.campaignId,t.position),
  check('adventure_chapters_title_check',sql`length(btrim(${t.title})) between 1 and 100`),
  check('adventure_chapters_position_check',sql`${t.position} >= 0`),
]);

export const adventureRegions = pgTable('adventure_regions', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id, { onDelete:'restrict' }),
  title: text('title').notNull(),
  source: text('source',{enum:['custom','bellwater']}).notNull(),
}, t => [unique().on(t.campaignId,t.id),check('adventure_regions_source_check',sql`${t.source} in ('custom','bellwater')`)]);

export const adventureLocations = pgTable('adventure_locations', {
  regionId: uuid('region_id').notNull().references(() => adventureRegions.id, { onDelete:'restrict' }),
  key: text('key').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
}, t => [primaryKey({columns:[t.regionId,t.key]})]);

export const adventureConnections = pgTable('adventure_connections', {
  regionId: uuid('region_id').notNull().references(() => adventureRegions.id, { onDelete:'restrict' }),
  key: text('key').notNull(),
  origin: text('origin').notNull(),
  destination: text('destination').notNull(),
}, t => [
  primaryKey({columns:[t.regionId,t.key]}),unique().on(t.regionId,t.origin,t.destination),
  check('adventure_connections_destination_check',sql`${t.destination} <> ${t.origin}`),
  foreignKey({columns:[t.regionId,t.origin],foreignColumns:[adventureLocations.regionId,adventureLocations.key]}),
  foreignKey({columns:[t.regionId,t.destination],foreignColumns:[adventureLocations.regionId,adventureLocations.key]}),
]);

export const adventureDefinitions = pgTable('adventure_definitions', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id, { onDelete:'restrict' }),
  regionId: uuid('region_id').notNull(),
  chapterId: uuid('chapter_id'),
  title: text('title').notNull(),
  mode: text('mode',{enum:['structured','open-ended']}).notNull(),
  entryScene: text('entry_scene').notNull(),
}, t => [
  unique().on(t.campaignId,t.id),unique().on(t.id,t.regionId),
  foreignKey({columns:[t.campaignId,t.regionId],foreignColumns:[adventureRegions.campaignId,adventureRegions.id]}),
  foreignKey({columns:[t.campaignId,t.chapterId],foreignColumns:[adventureChapters.campaignId,adventureChapters.id]}),
  check('adventure_definitions_mode_check',sql`${t.mode} in ('structured','open-ended')`),
]);

export const adventureScenes = pgTable('adventure_scenes', {
  definitionId: uuid('definition_id').notNull().references(() => adventureDefinitions.id, {onDelete:'restrict'}),
  regionId: uuid('region_id').notNull(),
  key: text('key').notNull(),
  locationKey: text('location_key').notNull(),
  title: text('title').notNull(),
  narrative: text('narrative').notNull(),
  choices: jsonb('choices').$type<SceneEntry[]>().notNull(),
}, t => [
  primaryKey({columns:[t.definitionId,t.key]}),unique().on(t.definitionId,t.locationKey),
  foreignKey({columns:[t.definitionId,t.regionId],foreignColumns:[adventureDefinitions.id,adventureDefinitions.regionId]}),
  foreignKey({columns:[t.regionId,t.locationKey],foreignColumns:[adventureLocations.regionId,adventureLocations.key]}),
  check('adventure_scenes_choices_check',sql`jsonb_typeof(${t.choices}) = 'array'`),
]);

export const adventureObjectives = pgTable('adventure_objectives', {
  definitionId: uuid('definition_id').notNull().references(() => adventureDefinitions.id,{onDelete:'restrict'}),
  key: text('key').notNull(),
  title: text('title').notNull(),
  required: boolean('required').notNull(),
  dependsOn: text('depends_on').array().notNull().default(sql`'{}'::text[]`),
}, t => [primaryKey({columns:[t.definitionId,t.key]})]);

export const adventureRuns = pgTable('adventure_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id,{onDelete:'restrict'}),
  definitionId: uuid('definition_id').notNull(),
  status: text('status',{enum:['running','completed','ended']}).notNull().default('running'),
  seed: text('seed').notNull(),
}, t => [
  unique().on(t.campaignId,t.id),unique().on(t.id,t.definitionId),
  foreignKey({columns:[t.campaignId,t.definitionId],foreignColumns:[adventureDefinitions.campaignId,adventureDefinitions.id]}),
  uniqueIndex('adventure_one_running_per_campaign').on(t.campaignId).where(sql`${t.status} = 'running'`),
  check('adventure_runs_status_check',sql`${t.status} in ('running','completed','ended')`),
]);

export const adventureVisits = pgTable('adventure_visits', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id').notNull().references(() => adventureRuns.id,{onDelete:'restrict'}),
  definitionId: uuid('definition_id').notNull(),
  sceneKey: text('scene_key').notNull(),
  ordinal: integer('ordinal').notNull(),
}, t => [
  unique().on(t.runId,t.id),unique().on(t.runId,t.ordinal),
  foreignKey({columns:[t.runId,t.definitionId],foreignColumns:[adventureRuns.id,adventureRuns.definitionId]}),
  foreignKey({columns:[t.definitionId,t.sceneKey],foreignColumns:[adventureScenes.definitionId,adventureScenes.key]}),
  check('adventure_visits_ordinal_check',sql`${t.ordinal} > 0`),
]);

/** Short lived, per-visit Bellwater exploration cursors. Never part of adventure revisions. */
export const adventureWorldPresence = pgTable('adventure_world_presence', {
  campaignId: uuid('campaign_id').notNull(),
  runId: uuid('run_id').notNull(),
  visitId: uuid('visit_id').notNull(),
  memberId: uuid('member_id').notNull(),
  trainerId: uuid('trainer_id').notNull(),
  pokemonId: uuid('pokemon_id').notNull(),
  area: text('area').notNull(),
  x: integer('x').notNull(),
  y: integer('y').notNull(),
  sequence: integer('sequence').notNull().default(0),
  movedAt: timestamp('moved_at',{withTimezone:true}).notNull().defaultNow(),
  seenAt: timestamp('seen_at',{withTimezone:true}).notNull().defaultNow(),
}, t => [
  primaryKey({columns:[t.visitId,t.memberId]}),
  foreignKey({columns:[t.campaignId,t.runId],foreignColumns:[adventureRuns.campaignId,adventureRuns.id]}),
  foreignKey({columns:[t.runId,t.visitId],foreignColumns:[adventureVisits.runId,adventureVisits.id]}),
  foreignKey({columns:[t.campaignId,t.memberId],foreignColumns:[campaignMembers.campaignId,campaignMembers.id]}),
  foreignKey({columns:[t.memberId,t.trainerId],foreignColumns:[campaignCharacters.memberId,campaignCharacters.id]}),
  foreignKey({columns:[t.trainerId,t.pokemonId],foreignColumns:[campaignPokemon.characterId,campaignPokemon.id]}),
  check('adventure_world_presence_area_check',sql`${t.area} in ('landing','causeway','tower','clinic','market')`),
  check('adventure_world_presence_position_check',sql`${t.x} between 0 and 27 and ${t.y} between 0 and 17`),
  check('adventure_world_presence_sequence_check',sql`${t.sequence} >= 0`),
  index('adventure_world_presence_expiry_idx').on(t.visitId,t.seenAt),
]);

export const campaignProgress = pgTable('campaign_progress', {
  campaignId: uuid('campaign_id').primaryKey().references(() => campaigns.id,{onDelete:'restrict'}),
  revision: integer('revision').notNull().default(0),
  startDisposition: text('start_disposition',{enum:['prior-play','pre-game']}),
  runId: uuid('run_id'),
  visitId: uuid('visit_id'),
}, t => [
  foreignKey({columns:[t.campaignId,t.runId],foreignColumns:[adventureRuns.campaignId,adventureRuns.id]}),
  foreignKey({columns:[t.runId,t.visitId],foreignColumns:[adventureVisits.runId,adventureVisits.id]}),
  check('campaign_progress_revision_check',sql`${t.revision} >= 0`),
  check('campaign_progress_start_disposition_check',sql`${t.startDisposition} in ('prior-play','pre-game')`),
  check('campaign_progress_check',sql`(${t.runId} is null) = (${t.visitId} is null)`),
]);

export const adventureObjectiveProgress = pgTable('adventure_objective_progress',{
  runId: uuid('run_id').notNull().references(() => adventureRuns.id,{onDelete:'restrict'}),
  definitionId: uuid('definition_id').notNull(),
  objectiveKey: text('objective_key').notNull(),
  status: text('status',{enum:['open','completed','failed']}).notNull().default('open'),
}, t => [
  primaryKey({columns:[t.runId,t.objectiveKey]}),
  foreignKey({columns:[t.runId,t.definitionId],foreignColumns:[adventureRuns.id,adventureRuns.definitionId]}),
  foreignKey({columns:[t.definitionId,t.objectiveKey],foreignColumns:[adventureObjectives.definitionId,adventureObjectives.key]}),
  check('adventure_objective_progress_status_check',sql`${t.status} in ('open','completed','failed')`),
]);

export const adventureRequests = pgTable('adventure_requests',{
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id').notNull(),
  runId: uuid('run_id').notNull(),
  visitId: uuid('visit_id').notNull(),
  memberId: uuid('member_id').notNull().references(() => campaignMembers.id,{onDelete:'restrict'}),
  trainerId: uuid('trainer_id').notNull().references(() => campaignCharacters.id,{onDelete:'restrict'}),
  kind: text('kind',{enum:['choice','travel','skill','text']}).notNull(),
  payload: jsonb('payload').$type<{choiceId?:string;connectionId?:string;text?:string}>().notNull(),
  status: text('status',{enum:['pending','accepted','rejected','cancelled']}).notNull().default('pending'),
  outcome: jsonb('outcome').$type<Record<string,unknown>>(),
}, t => [
  foreignKey({columns:[t.campaignId,t.runId],foreignColumns:[adventureRuns.campaignId,adventureRuns.id]}),
  foreignKey({columns:[t.runId,t.visitId],foreignColumns:[adventureVisits.runId,adventureVisits.id]}),
  foreignKey({columns:[t.campaignId,t.memberId],foreignColumns:[campaignMembers.campaignId,campaignMembers.id]}),
  foreignKey({columns:[t.memberId,t.trainerId],foreignColumns:[campaignCharacters.memberId,campaignCharacters.id]}),
  check('adventure_requests_kind_check',sql`${t.kind} in ('choice','travel','skill','text')`),
  check('adventure_requests_payload_check',sql`jsonb_typeof(${t.payload}) = 'object'`),
  check('adventure_requests_status_check',sql`${t.status} in ('pending','accepted','rejected','cancelled')`),
  index('adventure_requests_visit_idx').on(t.visitId,t.status),
  uniqueIndex('adventure_one_choice_per_visit_idx').on(t.visitId,t.memberId,sql`(${t.payload}->>'choiceId')`)
    .where(sql`${t.kind} in ('choice','skill') and ${t.status} in ('pending','accepted')`),
  uniqueIndex('adventure_one_travel_request_idx').on(t.visitId,t.memberId,sql`(${t.payload}->>'connectionId')`)
    .where(sql`${t.kind} = 'travel' and ${t.status} = 'pending'`),
]);

export const adventureEvents = pgTable('adventure_events',{
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id,{onDelete:'restrict'}),
  revision: integer('revision').notNull(),
  ordinal: integer('ordinal').notNull().default(0),
  actorId: text('actor_id').notNull().references(() => users.id,{onDelete:'restrict'}),
  kind: text('kind').notNull(),
  detail: jsonb('detail').$type<Record<string,unknown>>().notNull(),
  createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
}, t => [
  primaryKey({columns:[t.campaignId,t.revision,t.ordinal]}),
  check('adventure_events_revision_check',sql`${t.revision} > 0`),
  check('adventure_events_ordinal_check',sql`${t.ordinal} >= 0`),
]);

export const adventureReceipts = pgTable('adventure_receipts',{
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id,{onDelete:'restrict'}),
  actorId: text('actor_id').notNull().references(() => users.id,{onDelete:'restrict'}),
  commandId: uuid('command_id').notNull(),
  fingerprint: text('fingerprint').notNull(),
  result: jsonb('result').$type<Record<string,unknown>>().notNull(),
}, t => [primaryKey({columns:[t.campaignId,t.actorId,t.commandId]})]);

export const adventureEncounterLinks = pgTable('adventure_encounter_links',{
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id,{onDelete:'restrict'}),
  runId: uuid('run_id').notNull(),
  visitId: uuid('visit_id').notNull(),
  encounterId: uuid('encounter_id').unique(),
  status: text('status',{enum:['discovered','linked','settled','declined']}).notNull(),
}, t => [
  foreignKey({columns:[t.campaignId,t.runId],foreignColumns:[adventureRuns.campaignId,adventureRuns.id]}),
  foreignKey({columns:[t.runId,t.visitId],foreignColumns:[adventureVisits.runId,adventureVisits.id]}),
  foreignKey({columns:[t.campaignId,t.encounterId],foreignColumns:[campaignEncounters.campaignId,campaignEncounters.id]}),
  check('adventure_encounter_links_status_check',sql`${t.status} in ('discovered','linked','settled','declined')`),
  check('adventure_encounter_links_check',sql`${t.status} <> 'linked' or ${t.encounterId} is not null`),
  uniqueIndex('adventure_current_encounter_idx').on(t.visitId).where(sql`${t.status} in ('discovered','linked')`),
]);
