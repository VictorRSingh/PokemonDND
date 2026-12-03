import { z } from 'zod';
import { encounterTemplateInput } from '@/engine/core/adventure-encounter';
import { adventureInput, worldKey } from '@/engine/core/adventure';
import { trainerSkillProfileInput } from '@/engine/core/trainer-skill';

const uuid = z.string().uuid();
const envelope = { commandId: uuid, expectedRevision: z.number().int().min(0).max(2147483647) };

export const lifecycleInput = z.object({
  ...envelope,
  command: z.union([
    z.object({ kind: z.literal('begin'), definitionId: uuid, lobby:z.literal(true).optional() }).strict(),
    z.object({ kind:z.literal('trainer-profile'), trainerId:uuid, profile:trainerSkillProfileInput }).strict(),
    z.object({ kind: z.enum(['pause','resume','complete','archive']) }).strict(),
    z.object({ kind: z.literal('reconcile-legacy-start'), disposition: z.enum(['prior-play','pre-game']),
      reason: z.string().trim().min(1).max(500) }).strict(),
  ]),
}).strict();

export const definitionInput = z.union([
  z.object({ ...envelope, template: z.enum(['bellwater','bellwater-tower','bellwater-world']), mode: z.enum(['structured','open-ended']).optional() }).strict(),
  z.object({ ...envelope, definition: adventureInput }).strict(),
]);

export const commandInput = z.object({
  ...envelope,
  command: z.discriminatedUnion('kind',[
    z.object({kind:z.literal('heal-party'),visitId:uuid}).strict(),
    z.object({kind:z.literal('medicine-use'),visitId:uuid,item:z.enum(['potion','superpotion','hyperpotion']),pokemonId:uuid}).strict(),
    z.object({kind:z.literal('shop-sell'),visitId:uuid,item:z.enum(['pokeball','greatball','ultraball','hyperball','potion','superpotion','hyperpotion']),quantity:z.number().int().min(1).max(20)}).strict(),
    z.object({kind:z.literal('shop-buy'),visitId:uuid,item:z.enum(['pokeball','greatball','ultraball','hyperball','potion','superpotion','hyperpotion']),quantity:z.number().int().min(1).max(20)}).strict(),
    z.object({ kind: z.literal('travel'), visitId: uuid, connectionId: worldKey }).strict(),
    z.object({kind:z.literal('discover-encounter'),visitId:uuid,choiceId:worldKey}).strict(),
    z.object({kind:z.literal('gm-encounter'),visitId:uuid,template:encounterTemplateInput}).strict(),
    z.object({kind:z.literal('prepare-encounter'),visitId:uuid,linkId:uuid}).strict(),
    z.object({kind:z.literal('decline-encounter'),visitId:uuid,linkId:uuid}).strict(),
    z.object({kind:z.literal('settle-encounter'),visitId:uuid,linkId:uuid,encounterVersion:envelope.expectedRevision}).strict(),
    z.object({ kind: z.literal('choose'), visitId: uuid, choiceId: worldKey }).strict(),
    z.object({ kind: z.literal('request'), visitId: uuid, text: z.string().trim().min(1).max(1000) }).strict(),
    z.object({ kind: z.literal('adjudicate'), visitId: uuid, requestId: uuid, accept: z.boolean(),
      reason: z.string().trim().min(1).max(1000), modifier: z.number().int().min(-20).max(20).optional(), face:z.number().int().min(1).max(20).optional() }).strict(),
    z.object({ kind: z.literal('withdraw'), visitId: uuid, requestId: uuid }).strict(),
    z.object({ kind: z.literal('finish'), visitId: uuid }).strict(),
    z.object({ kind: z.literal('end'), visitId: uuid, reason: z.string().trim().min(1).max(500) }).strict(),
  ]),
}).strict();

export type LifecycleInput = z.output<typeof lifecycleInput>;
export type DefinitionInput = z.output<typeof definitionInput>;
export type AdventureCommand = z.output<typeof commandInput>;
