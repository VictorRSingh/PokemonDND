import type {PokemonCombatant} from './types';
export const nextOffensePenalty='next-offense-penalty';
export type NextRollKind='exposed-next-attack'|'next-attack-bonus'|'next-attack-advantage'|'next-attack-disadvantage'|typeof nextOffensePenalty;
export function nextAttackSources(actor:PokemonCombatant,target:PokemonCombatant){
 const a=actor.modifiers??[],t=target.modifiers??[];
 return {bonus:a.some(m=>m.kind==='next-attack-bonus')?1:0,
 advantage:[...(a.some(m=>m.kind==='next-attack-advantage')?['Next attack advantage']:[]),...(t.some(m=>m.kind==='exposed-next-attack')?['Exposed target']:[]),...(a.some(m=>m.kind==='sweet-scent'&&m.targetId===target.id)?['Sweet Scent']:[])],
 disadvantage:a.some(m=>m.kind==='next-attack-disadvantage')?['Next attack disadvantage']:[]};
}
export function consumeNextAttack(actor:PokemonCombatant,target:PokemonCombatant){
 const a=actor.modifiers??[],t=target.modifiers??[];
 return {actor:{...actor,modifiers:a.flatMap(m=>m.kind==='sweet-scent'&&m.targetId===target.id?(m.amount??0)>1?[{...m,amount:m.amount!-1}]:[]:['next-attack-bonus','next-attack-advantage','next-attack-disadvantage'].includes(m.kind)?[]:[m])},
 target:{...target,modifiers:t.filter(m=>m.kind!=='exposed-next-attack')}};
}
export function grantNextRoll(p:PokemonCombatant,kind:NextRollKind){
 return {...p,modifiers:[...(p.modifiers??[]).filter(m=>m.kind!==kind),{kind,expiresRound:Number.MAX_SAFE_INTEGER}]};
}
