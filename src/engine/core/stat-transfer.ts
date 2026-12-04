import type {Combatant,PokemonCombatant} from './types';
import type {AbilityKey} from '../data/types';
export const statKeys=['str','dex','con','int','wis','cha','ac','attack','damage','speed','save','critical','incomingAttack'] as const;
export type StatKey=typeof statKeys[number];
export type StatDelta=Readonly<Partial<Record<StatKey,number>>>;
type Modifier=NonNullable<Combatant['modifiers']>[number];
export function transferredStat(p:Combatant,key:StatKey){return (p.modifiers??[]).reduce((n,m)=>n+(m.kind==='stat-transfer'&&!(key==='ac'&&m.suppressAC)?m.statDelta?.[key]??0:0),0)}
export function transferredScores(p:Combatant,scores:Combatant['abilityScores']){const next={...scores};for(const k of ['str','dex','con','int','wis','cha'] as AbilityKey[])next[k]+=transferredStat(p,k);return next;}
/** Only independent numerical changes are materialized. Linked or mixed mechanics must not be copied as whole moves. */
export function statDeltaFor(p:Combatant,m:Modifier):StatDelta|undefined{
 let delta:StatDelta|undefined;
 switch(m.kind){
 case 'stat-transfer':delta=m.statDelta;break;
 case 'growl':case 'sand-attack':case 'mud-slap':case 'tearful-look':delta={attack:-1};break;
 case 'shadow-ball':delta={attack:-2};break;
 case 'persistent-attack-penalty':delta={attack:-(m.amount??1)};break;
 case 'leer':case 'tail-whip':delta={incomingAttack:1};break;
 case 'howl':case 'bulk-up-attack':delta={attack:1};break;
 case 'bulk-up-ac':delta={ac:1};break;
 case 'hone-claws':delta={attack:1,damage:1};break;
 case 'shell-smash':delta={attack:1,damage:1,ac:-1};break;
 case 'defense-curl':delta={ac:4};break;
 case 'iron-defense':delta={ac:6};break;
 case 'autotomize':delta={speed:10};break;
 case 'rock-polish':delta={ac:2,speed:20};break;
 case 'persistent-ac-penalty':case 'acid-spray':case 'clanging-scales':delta={ac:-(m.amount??1)};break;
 case 'all-score-boost':delta={str:1,dex:1,con:1,int:1,wis:1,cha:1};break;
 case 'flame-charge':delta={speed:m.amount??0};break;
 case 'cotton-spore':delta={speed:-10};break;
 case 'focus-energy':delta={critical:1};break;
 case 'acupressure':delta=m.amount===1?{attack:1}:m.amount===2?{damage:2}:m.amount===4?{save:1}:m.amount===5?{critical:1}:m.amount===6?{ac:1}:undefined;break;
 // Concentration-only numeric bonuses, detached from the original spell when exchanged.
 case 'agility':delta={speed:20};break;
 case 'whirlwind':case 'cotton-guard':case 'minimize':delta={ac:2};break;
 case 'coil':delta={ac:1,attack:1,damage:1};break;
 case 'defend-order':delta={ac:p.level>=17?4:p.level>=10?3:p.level>=5?2:1};break;
 case 'shift-gear':delta={attack:1,damage:1,speed:10};break;
 default:return undefined;
 }
 if(!delta)return undefined;
 const result={...delta};if(m.suppressAC)delete result.ac;
 return result;
}
function materialize(p:Combatant,m:Modifier,scale=1):Modifier|undefined{
 const delta=statDeltaFor(p,m);if(!delta)return undefined;
 const statDelta:Partial<Record<StatKey,number>>={};
 for(const k of statKeys)if(delta[k])statDelta[k]=delta[k]!*scale;
 return {kind:'stat-transfer',statDelta,expiresRound:m.expiresRound,...(m.expiresOnTurn?{expiresOnTurn:true}:{}),...(m.expiresAtEnd?{expiresAtEnd:true}:{})};
}
export function copyStatChanges(user:PokemonCombatant,target:PokemonCombatant){
 const copied=(target.modifiers??[]).flatMap(m=>{const e=materialize(target,m);return e?[e]:[]});
 // Replace the supported stat changes, rather than indefinitely stacking identical snapshots.
 return {...user,modifiers:[...(user.modifiers??[]).filter(m=>!statDeltaFor(user,m)),...copied]};
}
export function swapStatChanges(a:PokemonCombatant,b:PokemonCombatant){return [copyStatChanges(a,b),copyStatChanges(b,a)] as const;}
export function reverseStatChanges(p:PokemonCombatant){return {...p,modifiers:(p.modifiers??[]).map(m=>materialize(p,m,-1)??m)};}

/** Preserve penalties on the victim, even if a single modifier combines boosts and penalties. */
export function stealPositiveStats(user:PokemonCombatant,target:PokemonCombatant){
 const stolen:Modifier[]=[],retained:Modifier[]=[];
 for(const m of target.modifiers??[]){
  const delta=statDeltaFor(target,m);
  if(!delta){retained.push(m);continue;}
  const positive:Partial<Record<StatKey,number>>={},negative:Partial<Record<StatKey,number>>={};
  for(const k of statKeys){const value=delta[k]??0;if(!value)continue;const beneficial=k==='incomingAttack'?value<0:value>0;(beneficial?positive:negative)[k]=value;}
  if(!Object.keys(positive).length){retained.push(m);continue;}
  const base=materialize(target,m)!;
  stolen.push({...base,statDelta:positive});
  if(Object.keys(negative).length)retained.push({...base,statDelta:negative});
 }
 return [{...user,modifiers:[...(user.modifiers??[]),...stolen]},{...target,modifiers:retained}] as const;
}
