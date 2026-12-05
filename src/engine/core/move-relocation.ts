import type {EncounterState,PokemonCombatant,Position} from './types';
import {boardPosition} from './v2/placement';
import {gravityActive} from './gravity-field';
export function relocationDistance(a:Position,b:Position){return Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.elevation-b.elevation));}
function free(s:EncounterState,p:Position,id:string){
 return boardPosition(p,60)&&!['wall','blocked'].includes(s.battlefieldTerrain?.[p.x+','+p.y]??'')&&!s.combatants.some(c=>c.id!==id&&c.currentHP>0&&c.position&&relocationDistance(c.position,p)===0&&(c.kind==='pokemon'?c.deployment==='active':s.rules.trainerParticipation));
}
export function relocationPoint(s:EncounterState,p:PokemonCombatant,id:string,point?:Position,choice?:string){
 if(id==='teleport'&&choice==='escape'){
  if(s.kind!=='wild'||point||p.sideId!=='side-0'||p.wildEscapeCredit)throw Error('Teleport escape credit requires a wild battle and no prior credit or destination');
  return undefined;
 }
 if(choice!==undefined)throw Error('Invalid relocation choice');
 if(s.rules.battlefield!=='grid'||!p.position)throw Error('Relocation requires a positioned battlefield');
 const origin=p.position;
 if(id==='splash'){
  const dest=point??{...origin,elevation:Math.min(60,origin.elevation+50)};
  if(dest.x!==origin.x||dest.y!==origin.y||dest.elevation<origin.elevation||dest.elevation-origin.elevation>50||!free(s,dest,p.id))throw Error('Choose an unoccupied vertical Splash point up to 50 feet above you');
  if(dest.elevation>origin.elevation&&gravityActive(s,p))throw Error('Gravity prevents jumping');
  return dest;
 }
 if(!point||relocationDistance(origin,point)>40||!free(s,point,p.id))throw Error('Choose an unoccupied Teleport destination within 40 feet');
 if(point.elevation>0&&gravityActive(s,p))throw Error('Gravity prevents an airborne destination');
 return point;
}
/** A non-flying move-created jump lands at turn end; no undocumented falling damage. */
export function landMoveJumps(s:EncounterState,ids:readonly string[]):EncounterState{
 let state=s;
 for(const id of ids){
  const p=state.combatants.find(c=>c.id===id);
  if(p?.kind!=='pokemon'||!p.modifiers?.some(m=>m.kind==='move-jump'))continue;
  const original=p.position;
  let dest=original;
  if(original&&p.deployment==='active'){
   const cells:Position[]=[];
   for(let x=-30;x<=40;x+=5)for(let y=-30;y<=40;y+=5){const cell={x,y,elevation:0};if(free(state,cell,id))cells.push(cell);}
   const ground={...original,elevation:0};
   dest=cells.sort((a,b)=>relocationDistance(a,ground)-relocationDistance(b,ground)||a.x-b.x||a.y-b.y)[0]??original;
  }
  state={...state,combatants:state.combatants.map(c=>c.id===id?{...p,position:dest,modifiers:p.modifiers!.filter(m=>m.kind!=='move-jump')}:c)};
 }
 return state;
}
