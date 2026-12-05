import type {EncounterState,PokemonCombatant} from './types';
import type {GameDataRegistry} from '../data/registry';
import {diceOwner,diceLabel,type RandomSource} from './random';
import type {AreaRule} from './area-moves';
export function narrowDamagingArea(rule:AreaRule){
 return !rule.statusOnly&&!rule.sleepPool&&!rule.cloud&&!rule.sport&&!rule.cure&&!rule.explosion&&!!(rule.dice||rule.fixed||rule.randomDamage)&&(rule.lineWidth!==undefined?rule.lineWidth<=5:!rule.cone&&rule.radius*2<=5);
}
export function interceptDoubleTeam(state:EncounterState,source:PokemonCombatant,target:PokemonCombatant,registry:GameDataRegistry,rng:RandomSource,eligible:boolean){
 const effect=target.modifiers?.find(m=>m.kind==='double-team');
 if(!eligible||source.id===target.id||!effect||registry.getSpecies(source.pokemon.speciesId)?.senses.some(s=>/true\s*sight/i.test(s)))return {state,avoided:false};
 const face=diceOwner(target.name,'Double Team',()=>diceLabel('Duplicate interception d4',()=>rng.nextInt(1,4)));
 if(face<3)return {state,avoided:false};
 return {state:{...state,combatants:state.combatants.map(c=>c.id===target.id?{...c,modifiers:c.modifiers?.filter(m=>m.kind!=='double-team')}:c)},avoided:true};
}
