import type {PokemonCombatant} from './types';
import {effectiveScores} from './advanced-modifiers';
export type ConditionalDamage='target-low-hp'|'actor-ailment-dice'|'actor-low-hp-tier'|'lower-dex-dice'|'target-status-modifier'|'target-paralyzed-dice'|'target-poisoned-dice'|'actor-low-hp-half'|'target-high-hp-modifier'|'held-item-half'|'asleep-move-double';
/** Separate dice, MOVE modifier and pre-type damage factors: they are not interchangeable. */
export function conditionalDamage(rule:ConditionalDamage|undefined,actor:PokemonCombatant,target:PokemonCombatant){
 let dice=1,move=1,total=1;
 switch(rule){
 case 'held-item-half':total=actor.pokemon.heldItemId?0.5:1;break;
 case 'asleep-move-double':move=target.volatile.some(m=>m.kind==='asleep')?2:1;break;
 case 'target-low-hp':total=target.currentHP*2<target.maximumHP?2:1;break;
 case 'actor-ailment-dice':dice=actor.nonvolatile&&['poisoned','paralyzed','burned'].includes(actor.nonvolatile.kind)?2:1;break;
 case 'actor-low-hp-tier':total=actor.currentHP*10<=actor.maximumHP?3:actor.currentHP*2<actor.maximumHP?2:1;break;
 case 'lower-dex-dice':dice=effectiveScores(actor).dex<effectiveScores(target).dex?2:1;break;
 case 'target-status-modifier':move=target.nonvolatile||target.volatile.length?2:1;break;
 case 'target-paralyzed-dice':dice=target.nonvolatile?.kind==='paralyzed'?2:1;break;
 case 'target-poisoned-dice':dice=target.nonvolatile?.kind==='poisoned'?2:1;break;
 case 'actor-low-hp-half':total=actor.currentHP*2<actor.maximumHP?0.5:1;break;
 case 'target-high-hp-modifier':move=target.currentHP*2>=target.maximumHP?2:1;break;
 }
 return {dice,move,total};
}
