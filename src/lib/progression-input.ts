import { z } from 'zod';
import { idInput } from './game-validation';
import { ABILITY_KEYS } from '@/engine/data/types';
import { progressionPolicyInput, speciesKey } from '@/engine/core/progression-policy';

const revision = z.number().int().min(0).max(2147483647);
export const progressionCommandInput = z.discriminatedUnion('kind', [
  z.object({kind:z.literal('policy'),expectedRevision:revision,settings:progressionPolicyInput}).strict(),
  z.object({kind:z.literal('team'),expectedRevision:revision,slots:z.array(idInput.nullable()).length(6)}).strict(),
  z.object({kind:z.literal('starter'),speciesId:speciesKey}).strict(),
  z.object({kind:z.enum(['approve-import','decline-import','withdraw-import']),requestId:idInput}).strict(),
  z.object({kind:z.literal('advancement'),offerId:idInput,expectedRevision:revision,option:z.string().min(1).max(72).nullable(),
    points:z.partialRecord(z.enum(ABILITY_KEYS),z.number().int().min(0).max(20)).optional(),replacement:speciesKey.optional()}).strict(),
]);
export type ProgressionCommand = z.output<typeof progressionCommandInput>;
