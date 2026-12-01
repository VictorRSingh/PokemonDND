import { z } from 'zod';

export const speciesKey = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(72);
const speciesList = z.array(speciesKey).max(32).refine(ids => new Set(ids).size === ids.length, 'Duplicate species');
const basisPoints = z.number().int().min(0).max(10000);

export const progressionPolicyInput = z.object({
  starters: speciesList.default([]),
  restrictedImport: z.object({
    allowedSpecies: speciesList,
    maximumLevel: z.number().int().min(1).max(20),
    maximumPokemon: z.number().int().min(1).max(100),
  }).strict().nullable().default(null),
  hpGrowth: z.enum(['average','roll','maximum']).default('average'),
  reserveXpBasisPoints: basisPoints.default(5000),
  repeatAdventureRewards: z.boolean().default(false),
  captureXpBasisPoints: basisPoints.default(0),
  persistentResources: z.object({hp:z.boolean(),pp:z.boolean(),status:z.boolean()}).strict()
    .default({hp:false,pp:false,status:false}),
  defeat: z.enum(['no-additional-penalty','campaign-ruling']).default('no-additional-penalty'),
  permanentDeath: z.enum(['disabled','explicit-ruling']).default('disabled'),
}).strict();

export type ProgressionPolicy = z.output<typeof progressionPolicyInput>;
export type PolicySnapshot = { revision: number; settings: ProgressionPolicy; ruleTableVersion: string | null };
