import {concentrating,withinField} from './concentration';
import {typeMultiplier} from './resolution';
import type {DamageType,PokemonSpeciesDefinition} from '../data/types';
import type {GameDataRegistry} from '../data/registry';
import type {Combatant,EncounterState} from './types';
import { effectiveDefensivePokemonTypes,effectiveTypeMultiplier } from './effective-types';
import {isRaised} from './grounding';
import {gravityActive} from './gravity-field';

export function foresightType(type:DamageType){return type==='normal'||type==='fighting'||type==='ghost'}
export function moveEffectiveness(state:EncounterState,actor:Combatant,target:Combatant,type:DamageType,species:PokemonSpeciesDefinition,registry:GameDataRegistry,foresight=!!actor.modifiers?.some(m=>m.kind==='foresight')){
 const types=target.kind==='pokemon'?effectiveDefensivePokemonTypes(target,species.types):species.types;
 const native=target.kind==='pokemon'?effectiveTypeMultiplier(type,target,species,registry):typeMultiplier(type,species);
 const personal=foresightType(type)&&(foresight||concentrating(actor,'odor-sleuth')&&withinField(state,actor,target,30));
 const marked=types.some(t=>t==='dark'||t==='ghost')&&target.modifiers?.some(m=>m.kind==='miracle-eye');
 const forcedGrounded=gravityActive(state,target)||target.modifiers?.some(m=>m.kind==='grounded')===true;
 const roostingFlying=type==='ground'&&types.includes('flying')&&target.modifiers?.some(m=>m.kind==='roost');
 if(type==='ground'&&!forcedGrounded&&!marked&&(concentrating(target,'magnet-rise')||isRaised(state,target,registry)&&!roostingFlying))return 0;
 if(native!==0)return native;
 const roost=type==='ground'&&types.includes('flying')&&(roostingFlying||forcedGrounded);
 if(!personal&&!marked&&!roost)return native;
 // The local registry has consistent monotype data for every type. Remove zero factors,
 // retain nonzero factors, and cap to the engine's existing non-stacking type scale.
 const multiplier=types.reduce((n,t)=>{
  const mono=registry.species.find(p=>p.types.length===1&&p.types[0]===t);
  if(!mono)throw Error('No monotype reference for '+t);
  const factor=typeMultiplier(type,mono);
  return n*(factor===0?1:factor);
 },1);
 return Math.max(0.5,Math.min(2,multiplier));
}
