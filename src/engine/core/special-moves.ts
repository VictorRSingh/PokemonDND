import {transferredStat} from './stat-transfer';
import {insideSmog} from './area-moves';
import {compiledDirectMoves} from './compiled-direct-moves';
import type {Combatant,EncounterState,Position,PokemonCombatant} from './types';
import {tacticalCover} from './targeting';
import {statusRestrictions} from './status-rules';
import {effectiveAC,effectiveSpeed} from './defensive-effects';
import {barrierBonus,growthSides,rageDamageBonus,tailwindActive} from './concentration';
import {acupuncture} from './advanced-modifiers';
export type BuffChoice=string;
export const statBuffMoves=['bulk-up','hone-claws','shell-smash'] as const;
export function statAttackBonus(p:Combatant){return transferredStat(p,'attack')+acupuncture(p,1)+2*(p.modifiers?.some(m=>m.kind==='work-up')?1:0)+(p.modifiers??[]).filter(m=>m.kind==='bulk-up-attack'||m.kind==='hone-claws'||m.kind==='shell-smash'||m.kind==='coil'||m.kind==='quiver-dance'||m.kind==='shift-gear').length}
export function statDamageBonus(p:Combatant){return transferredStat(p,'damage')+2*acupuncture(p,2)+(p.modifiers??[]).filter(m=>m.kind==='hone-claws'||m.kind==='shell-smash'||m.kind==='coil'||m.kind==='quiver-dance'||m.kind==='shift-gear').length}
export type BoostDiceRule='stored-power'|'power-trip'|'punishment';
export function boostDamageDice(rule:BoostDiceRule,p:PokemonCombatant,s:EncounterState){
 let count=0;
 for(const effect of p.modifiers??[]){
  const single={...p,modifiers:[effect]};
  const attack=statAttackBonus(single)>0||['howl','meditate','dragon-dance','sharpen','next-attack-bonus'].includes(effect.kind);
  const damage=statDamageBonus(single)>0||rageDamageBonus(single)>0;
  const ac=effectiveAC(single)>p.armorClass||effect.kind==='kinesis'&&!effect.suppressAC;
  if(rule==='punishment'){
   count+=Number(attack||damage||ac);
   continue;
  }
  count+=Number(attack)+Number(damage)+Number(ac);
  if(rule==='power-trip'){
   if(effect.kind==='all-score-boost')count+=Object.keys(p.abilityScores).length;
   if(['focus-energy','harden','geomancy','cosmic-power','next-attack-advantage'].includes(effect.kind)||acupuncture(single,3)||acupuncture(single,4)||acupuncture(single,5))count++;
   if((Object.keys(p.speed) as (keyof Combatant['speed'])[]).some(mode=>effectiveSpeed(single,mode)>(p.speed[mode]??0)))count++;
  }
 }
 if(barrierBonus(p,s)>barrierBonus(p))count++;
 if(growthSides(p,s))count++;
 if(rule==='power-trip'&&tailwindActive(p,s)&&!tailwindActive(p))count++;
 return count;
}
const distance=(a:Position,b:Position)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.elevation-b.elevation));
type AttackApproach={readonly distance:number;readonly targetRange?:number};
const compiledApproaches:Readonly<Record<string,{readonly range:number;readonly approach?:AttackApproach}>>=compiledDirectMoves;
export function moveApproach(moveId:string):AttackApproach|undefined {
 if(moveId==='quick-attack')return {distance:10};
 return compiledApproaches[moveId]?.approach;
}
export function attackApproachPath(s:EncounterState,actor:PokemonCombatant,target:Combatant,reach:number,approach:AttackApproach):Position[]|null{
 if(s.rules.battlefield!=='grid')return [];
 if(!actor.position||!target.position)return null;
 const start=actor.position,end=target.position;
 if(approach.targetRange!==undefined&&distance(start,end)>approach.targetRange)return null;
 const canHit=(p:Position)=>distance(p,end)<=reach&&tacticalCover(s,p,end)!=='full';
 if(canHit(start))return [];
 const multiplier=statusRestrictions(actor).movementMultiplier;
 if(!multiplier)return null;
 const queue:{p:Position;path:Position[];cost:number}[]=[{p:start,path:[],cost:0}],seen=new Map([[start.x+','+start.y,0]]);
 while(queue.length){
  queue.sort((a,b)=>a.cost-b.cost||a.p.x-b.p.x||a.p.y-b.p.y);
  const {p,path,cost}=queue.shift()!;
  if(cost!==seen.get(p.x+','+p.y))continue;
  if(canHit(p))return path;
  for(let dx=-5;dx<=5;dx+=5)for(let dy=-5;dy<=5;dy+=5){
   if(!dx&&!dy)continue;
   const n={x:p.x+dx,y:p.y+dy,elevation:p.elevation};
   if(n.x<-30||n.x>40||n.y<-30||n.y>40)continue;
   const tile=s.battlefieldTerrain?.[n.x+','+n.y]??'normal';
   const airborne=n.elevation>0&&effectiveSpeed(actor,'flying')>0;
   if(!airborne&&(tile==='wall'||tile==='blocked'||n.elevation!==0))continue;
   const swimming=tile==='water'&&effectiveSpeed(actor,'swimming')>0;
   if(!airborne&&!swimming&&!effectiveSpeed(actor,'walking'))continue;
   if(s.combatants.some(c=>c.id!==actor.id&&c.currentHP>0&&c.position&&distance(c.position,n)===0&&(c.kind==='pokemon'?c.deployment==='active':s.rules.trainerParticipation)))continue;
   const next=cost+Math.ceil(5*Math.max(airborne||swimming?1:tile==='difficult'||tile==='water'?2:1,insideSmog(s,n)?2:1)/multiplier),key=n.x+','+n.y;
   if(next>approach.distance||next>=(seen.get(key)??Infinity))continue;
   seen.set(key,next);queue.push({p:n,path:[...path,n],cost:next});
  }
 }
 return null;
}
