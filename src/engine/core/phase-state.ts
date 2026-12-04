import type {Combatant,EncounterState,PokemonCombatant,Position} from './types';
import {tacticalCover} from './targeting';
export const phaseMoveIds=['bounce','dig','dive','fly','phantom-force','shadow-force'] as const;
export function isPhaseMove(id:string){return phaseMoveIds.some(x=>x===id);}
export function phaseState(p:Combatant){return p.modifiers?.find(m=>m.kind==='phase-charge');}
export function phaseTargetAllowed(p:Combatant,moveId:string){if(p.modifiers?.some(m=>m.kind==='ethereal'))return false;if(p.modifiers?.some(m=>m.kind==='burrowed')&&!['earthquake','magnitude'].includes(moveId))return false;const phase=phaseState(p);return !phase||moveId==='swift'||moveId==='sky-uppercut'&&['fly','bounce','sky-drop'].includes(phase.moveId??'');}
export function clearPhase<T extends Combatant>(p:T):T{return phaseState(p)?{...p,modifiers:p.modifiers!.filter(m=>m.kind!=='phase-charge')}:p;}
export function preparePhaseTurn(s:EncounterState,ids:readonly string[]):EncounterState{if(!s.combatants.some(p=>ids.includes(p.id)&&phaseState(p)))return s;return {...s,combatants:s.combatants.map(p=>ids.includes(p.id)&&phaseState(p)?{...p,modifiers:p.modifiers!.map(m=>m.kind==='phase-charge'?{...m,amount:1}:m)}:p)};}
const distance=(a:Position,b:Position)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.elevation-b.elevation));
/** Release placement is deterministic: nearest legal unoccupied ground square in melee reach, then x/y. */
export function phaseLanding(s:EncounterState,actor:PokemonCombatant,target:Combatant,range:number,reach:number,requested?:Position):Position|undefined|null{
 if(s.rules.battlefield!=='grid')return actor.position;
 if(!actor.position||!target.position||distance(actor.position,target.position)>range)return null;
 if(requested){const p=requested;if(p.elevation!==0||distance(p,actor.position)>range||distance(p,target.position)>reach||p.x< -30||p.x>40||p.y< -30||p.y>40||['blocked','wall'].includes(s.battlefieldTerrain?.[p.x+','+p.y]??'')||s.combatants.some(c=>c.id!==actor.id&&c.currentHP>0&&c.position&&distance(c.position,p)===0&&(c.kind==='pokemon'?c.deployment==='active':s.rules.trainerParticipation))||tacticalCover(s,p,target.position)==='full')return null;return p;}
 const origin=actor.position,dest=target.position;if(distance(origin,dest)<=reach&&tacticalCover(s,origin,dest)!=='full')return origin;
 const cells:Position[]=[];
 for(let x=dest.x-reach;x<=dest.x+reach;x+=5)for(let y=dest.y-reach;y<=dest.y+reach;y+=5){const p={x,y,elevation:0};if(x< -30||x>40||y< -30||y>40||distance(p,origin)>range||distance(p,dest)>reach||['blocked','wall'].includes(s.battlefieldTerrain?.[x+','+y]??'')||s.combatants.some(c=>c.id!==actor.id&&c.currentHP>0&&c.position&&distance(c.position,p)===0&&(c.kind==='pokemon'?c.deployment==='active':s.rules.trainerParticipation))||tacticalCover(s,p,dest)==='full')continue;cells.push(p);}
 return cells.sort((a,b)=>distance(a,origin)-distance(b,origin)||a.x-b.x||a.y-b.y)[0]??null;
}
