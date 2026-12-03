import {concentrating,withinField} from './concentration';
import {typeMultiplier} from './resolution';
import type {DamageType,PokemonSpeciesDefinition} from '../data/types';
import type {GameDataRegistry} from '../data/registry';
import type {Combatant,EncounterState} from './types';

export function foresightType(type:DamageType){return type==='normal'||type==='fighting'||type==='ghost'}
export function moveEffectiveness(state:EncounterState,actor:Combatant,target:Combatant,type:DamageType,species:PokemonSpeciesDefinition,registry:GameDataRegistry,foresight=!!actor.modifiers?.some(m=>m.kind==='foresight')){
 if(type==='ground'&&concentrating(target,'magnet-rise'))return 0;
 const native=typeMultiplier(type,species);
 if(native!==0)return native;
 const personal=foresightType(type)&&(foresight||concentrating(actor,'odor-sleuth')&&withinField(state,actor,target,30));
 const marked=species.types.some(t=>t==='dark'||t==='ghost')&&target.modifiers?.some(m=>m.kind==='miracle-eye');
 const roost=type==='ground'&&species.types.includes('flying')&&target.modifiers?.some(m=>m.kind==='roost');
 if(!personal&&!marked&&!roost)return native;
 // The local registry has consistent monotype data for every type. Remove zero factors,
 // retain nonzero factors, and cap to the engine's existing non-stacking type scale.
 const multiplier=species.types.reduce((n,t)=>{
  const mono=registry.species.find(p=>p.types.length===1&&p.types[0]===t);
  if(!mono)throw Error('No monotype reference for '+t);
  const factor=typeMultiplier(type,mono);
  return n*(factor===0?1:factor);
 },1);
 return Math.max(0.5,Math.min(2,multiplier));
}
