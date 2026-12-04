import {transferredStat} from './stat-transfer';
import {gravityActive} from './gravity-field';
import {bindingPenalty} from './moves/mechanics/bindings';
import {acupuncture,powerSwap,stringPenalty} from './advanced-modifiers';
import {barrierBonus,flowerShieldBonus,tailwindActive,withinField,magneticFluxActive} from './concentration';
import type {Combatant,EncounterState} from './types';
import type {DamageType} from '../data/types';
export function sportEffectiveness(p:Combatant,type:DamageType,multiplier:number){
 const sport=type==='fire'?'water-sport':type==='electric'?'mud-sport':undefined;
 if(!sport||!p.modifiers?.some(effect=>effect.kind===sport))return multiplier;
 return multiplier>=1?multiplier/2:0;
}
export const defensiveMoves:Readonly<Record<string,{ac:number;speed:number;rounds:number;stacks:number;bonus?:boolean;dice?:readonly number[]}>>=Object.freeze({
 'diamond-storm':{ac:2,speed:0,rounds:3,stacks:1},
 harden:{ac:0,speed:0,rounds:1,stacks:1,bonus:true,dice:[4,6,10,12]},
 'defense-curl':{ac:4,speed:0,rounds:1,stacks:1},
 'iron-defense':{ac:6,speed:0,rounds:1,stacks:1},
 autotomize:{ac:0,speed:10,rounds:10,stacks:3},
 'rock-polish':{ac:2,speed:20,rounds:3,stacks:1}
});
export function effectiveAC(p:Combatant,s?:EncounterState,ignoreBoosts=false){const swap=powerSwap(p);const base=swap&&!p.modifiers?.some(m=>m.kind==='power-trick'&&m.suppressAC)?p.abilityScores[swap]:p.armorClass;return (ignoreBoosts?Math.min(base,p.armorClass):base)+(ignoreBoosts?0:(p.modifiers?.some(m=>m.kind==='acupressure'&&m.amount===6&&m.suppressAC)?0:acupuncture(p,6))+barrierBonus(p,s)+flowerShieldBonus(p,s))+(p.modifiers??[]).reduce((n,m)=>{if(m.suppressAC)return n;const change=(m.kind==='stat-transfer'?(m.statDelta?.ac??0):m.kind==='cotton-guard'||m.kind==='minimize'||m.kind==='acid-armor'||m.kind==='charge'&&m.amount!==1?2:m.kind==='move-charge'?(m.damageBonus??0):m.kind==='whirlwind'?2:m.kind==='coil'?1:m.kind==='quiver-dance'?(p.level>=10?2:1):m.kind==='defend-order'?(p.level>=17?4:p.level>=10?3:p.level>=5?2:1):m.kind==='magnetic-flux'?(magneticFluxActive(p)?m.amount??0:0):m.kind==='bulk-up-ac'?1:m.kind==='stockpile'?1:m.kind==='v-create'?-2:m.kind==='shell-smash'?-1:['guard-split','guard-swap','guard-swap-target'].includes(m.kind)?(m.amount??0):m.kind==='persistent-ac-penalty'||m.kind==='acid-spray'||m.kind==='clanging-scales'?-(m.amount??1):defensiveMoves[m.kind]?.ac??0);return n+(ignoreBoosts?Math.min(0,change):change)},0)}
/** Reset AC contributions without discarding unrelated parts of a mixed effect. Odor ends the entire AC-boosting move instead. */
export function resetArmorChanges<T extends Combatant>(p:T,positiveOnly:boolean):T{
 const modifiers=(p.modifiers??[]).flatMap(m=>{
  if(m.suppressAC)return [m];
  const change=effectiveAC({...p,modifiers:[m]})-p.armorClass;
  const relevant=change!==0||m.kind==='kinesis'||m.kind==='barrier';
  if(positiveOnly)return change>0||m.kind==='kinesis'||m.kind==='barrier'?[]:[m];
  return relevant?(m.kind==='power-trick'?[]:[{...m,suppressAC:true}]):[m];
 });
 return {...p,modifiers};
}
export function effectiveSpeed(p:Combatant,mode:keyof Combatant['speed']='walking',s?:EncounterState){const base=p.speed[mode];return mode==='flying'&&!!s&&gravityActive(s,p)||p.modifiers?.some(m=>m.kind==='phase-charge')||!base||mode==='flying'&&p.modifiers?.some(m=>m.kind==='grounded')||p.modifiers?.some(m=>['ingrain','grapple','restrain','anchor','spider-web','mud-shot'].includes(m.kind))?0:Math.floor(Math.max(0,base+transferredStat(p,'speed')+(p.modifiers??[]).reduce((n,m)=>n+(m.kind==='geomancy'?10:m.kind==='kinesis'&&['walking','flying','swimming'].includes(mode)?20:m.kind==='agility'?20:m.kind==='shift-gear'?10:m.kind==='flame-charge'?(m.amount??0):m.kind==='cotton-spore'?-10:mode==='walking'&&(m.kind==='speed-swap'||m.kind==='speed-swap-target')?(m.amount??0):defensiveMoves[m.kind]?.speed??0),0)-stringPenalty(p)-bindingPenalty(p))*(tailwindActive(p,s)?2:1)*(p.modifiers?.some(m=>m.kind==='hammer-slow')?0.5:1))}
export function kingsShieldActive(p:Combatant){return !!p.modifiers?.some(m=>m.kind==='kings-shield');}
export function matBlockActive(p:Combatant,s?:EncounterState){
 if(p.kind!=='pokemon'||p.currentHP<=0||p.deployment!=='active')return false;
 return !!p.modifiers?.some(m=>m.kind==='mat-block')||!!s?.combatants.some(c=>c.kind==='pokemon'&&c.currentHP>0&&c.deployment==='active'&&c.sideId===p.sideId&&c.modifiers?.some(m=>m.kind==='mat-block')&&withinField(s,c,p,15));
}
/** Move damage only; unrelated status ticks, hazards and manual rulings remain separate. */
export function moveDamageAfterDefense(p:Combatant,amount:number,type:DamageType='typeless',nativeMultiplier=1,state?:EncounterState){
 if(matBlockActive(p,state))return 0;
 const reduced=damageAfterDefense(p,amount,type,nativeMultiplier);
 return kingsShieldActive(p)?0:reduced;
}
/** Input has already been adjusted for native type effectiveness. Apply temporary defenses once. */
export function damageAfterDefense(p:Combatant,amount:number,type:DamageType='typeless',nativeMultiplier=1){
 if(!Number.isSafeInteger(amount)||amount<0)throw Error('Invalid damage');
 const mods=p.modifiers??[];
 const hardened=Math.max(0,amount-(mods.find(m=>m.kind==='harden')?.amount??0));
 const reduced=mods.some(m=>m.kind==='iron-defense')?(nativeMultiplier===0.5?0:Math.floor(hardened/2)):type==='normal'&&nativeMultiplier>0.5&&mods.some(m=>m.kind==='defense-curl'||m.kind==='rage')?Math.floor(hardened/2):hardened;
 return mods.some(m=>m.kind==='aurora-veil')?Math.floor(reduced/2):reduced;
}
export function moveResource(timing:string|undefined):'action'|'bonus-action'{return timing?.trim().toLowerCase()==='1 bonus action'?'bonus-action':'action'}
export function moveResourceAvailable(resources:{actionAvailable:boolean;bonusActionAvailable:boolean}|undefined,timing:string|undefined){return !!resources&&(moveResource(timing)==='bonus-action'?resources.bonusActionAvailable:resources.actionAvailable)}
