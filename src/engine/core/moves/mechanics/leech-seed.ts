import type {EncounterState,PokemonCombatant} from '../../types';
import type {GameDataRegistry} from '../../../data/registry';
import {restoreRandom,diceOwner} from '../../random';
import {rollDice} from '../../dice';
import {moveEffectiveness} from '../../immunity-effects';
import {moveDamageAfterDefense} from '../../defensive-effects';
import {evaluateAbility} from '../../ability-effects';
import {applyDamage,concentrationDamage} from '../mechanics';
const team=(p:PokemonCombatant)=>p.trainerId??(p as PokemonCombatant&{teamId?:string}).teamId;
export function tickLeechSeed(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry||!s.combatants.some(c=>ids.includes(c.id)&&c.modifiers?.some(m=>m.kind==='leech-seed')))return s;
 const rng=restoreRandom(s.rngState),events=[...(s.concentrationEvents??[])];let state=s;
 const set=(p:PokemonCombatant)=>{state={...state,combatants:state.combatants.map(c=>c.id===p.id?p:c)}};
 for(const id of ids){let p=state.combatants.find(c=>c.id===id);if(p?.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0)continue;
 for(const mark of p.modifiers?.filter(m=>m.kind==='leech-seed')??[]){if(p.currentHP<=0)break;const owner=state.combatants.find(c=>c.id===mark.sourceId);if(owner?.kind!=='pokemon')continue;
 const [count,sides]=['1d4','2d4','2d6','2d8'][(mark.sourceLevel??owner.level)>=17?3:(mark.sourceLevel??owner.level)>=10?2:(mark.sourceLevel??owner.level)>=5?1:0].split('d').map(Number);
 const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw Error('Unknown seeded species');const mult=moveEffectiveness(state,owner,p,'grass',species,registry,false);
 let damage=Math.floor(diceOwner(owner.name,'Leech Seed recurring damage',()=>rollDice({count,sides,modifier:0},rng,'digital')).total*mult);
 for(const effect of evaluateAbility({hook:'before-damage',state,owner:p,counterpart:owner,moveId:'leech-seed',damageType:'grass',amount:damage},registry))if(effect.kind==='damage-multiplier')damage=Math.floor(damage*effect.multiplier);
 damage=moveDamageAfterDefense(p,damage,'grass',mult,state);const before=p.currentHP+p.temporaryHP;p=concentrationDamage(applyDamage(p,damage,true,state,owner.id,'grass',false),damage,rng,registry,state);set(p);
 const allies=state.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.sideId===owner.sideId&&c.deployment==='active'&&c.currentHP>0&&(c.id===owner.id||!!team(owner)&&team(c)===team(owner))).sort((a,b)=>a.id.localeCompare(b.id));const healer=allies.find(c=>c.id===owner.id)??allies[0];const heal=healer?Math.min(healer.maximumHP-healer.currentHP,Math.floor((before-p.currentHP-p.temporaryHP)/2)):0;if(healer&&heal)set({...healer,currentHP:healer.currentHP+heal});events.push('Leech Seed: '+p.name+' took '+damage+' Grass damage'+(healer?' and '+healer.name+' recovered '+heal+' HP':''));
 }}return {...state,rngState:rng.snapshot(),concentrationEvents:events};
}
