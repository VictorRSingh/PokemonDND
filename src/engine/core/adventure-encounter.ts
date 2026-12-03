import { z } from 'zod';
import type { GameDataRegistry } from '../data/registry';
import { createRandom } from './random';
import { generatedPokemon } from './persistent-combat';
import { applyV2Combat } from './v2/combat';
import type { V2Encounter } from './v2/types';

const adventureBattleOutcome=z.enum(['victory','defeat','draw','cancelled','terminated']);

export const encounterTemplateInput=z.object({
  title:z.string().trim().min(1).max(100),
  pool:z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(72)).min(1).max(16)
    .refine(pool=>new Set(pool).size===pool.length,'Use each species once in an encounter pool.'),
  count:z.number().int().min(1).max(3).default(1),
  map:z.enum(['clearing','trail']).default('clearing'),
  difficulty:z.enum(['campaign','easy','normal','hard']).default('campaign'),
  victory:z.object({
    message:z.string().trim().min(1).max(1000),
    objective:z.string().regex(/^[a-z][a-z0-9-]{0,39}$/).optional(),
  }).strict().optional(),
  aftermath:z.partialRecord(adventureBattleOutcome,z.string().trim().min(1).max(6000)).optional(),
}).strict();

export type AdventureEncounterTemplate=z.output<typeof encounterTemplateInput>;
export type AdventureEncounterTrigger='story'|'random'|'wild'|'gm';
export type AdventureBattleOutcome=z.infer<typeof adventureBattleOutcome>;

export function validateEncounterPool(template:AdventureEncounterTemplate,registry:GameDataRegistry) {
  for(const key of template.pool){
    if(registry.getSpecies(key)?.id!==key)throw Error('Unknown encounter species: '+key);
    try{generatedPokemon(registry,key,'pool-validation','side-1',{x:5,y:0,elevation:0});}
    catch{throw Error('Encounter species has no valid combat setup: '+key);}
  }
}

export function encounterSpecies(template:AdventureEncounterTemplate,seed:number){
  const random=createRandom(seed);
  return Array.from({length:template.count},()=>template.pool[random.nextInt(0,template.pool.length-1)]);
}

export function generateAdventureBattle(base:V2Encounter,template:AdventureEncounterTemplate,registry:GameDataRegistry,seed:number,automated:boolean) {
  validateEncounterPool(template,registry);
  const terrain:Record<string,'difficult'>={};
  if(template.map==='trail'){
    for(const x of [-10,-5,10,15]){
      for(const y of [-5,5])terrain[x+','+y]='difficult';
    }
  }
  let state=applyV2Combat(base,base.version,{action:'map',terrain},{registry}).result.state;
  state=applyV2Combat(state,state.version,{action:'configure',difficulty:template.difficulty,
    ...(automated&&state.rules.rollMode==='manual'?{dice:'digital' as const}:{})},{registry}).result.state;
  for(const speciesId of encounterSpecies(template,seed)){
    state=applyV2Combat(state,state.version,{action:'register',side:1,selection:{kind:'species',speciesId}},{registry}).result.state;
  }
  return {...state,version:base.version};
}
