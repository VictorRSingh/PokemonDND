import {insideSmog} from './area-moves';
import {effectiveSpeed} from './defensive-effects';
import {statusRestrictions} from './status-rules';
import type {EncounterState,PokemonCombatant,Position} from './types';
import {boardPosition,samePosition} from './v2/placement';

export function pushAway(state:EncounterState,source:Position|undefined,target:PokemonCombatant,distance:number|'speed'):PokemonCombatant{
 const start=target.position;
 if(state.rules.battlefield!=='grid'||!source||!start)return target;
 const dx=start.x-source.x,dy=start.y-source.y;
 const length=Math.max(Math.abs(dx),Math.abs(dy));
 if(!length)return target;
 const walking=start.elevation===0;
 const canSwim=effectiveSpeed(target,'swimming',state)>0;
 const water=state.battlefieldTerrain?.[start.x+','+start.y]==='water';
 const speed=effectiveSpeed(target,walking?(water&&canSwim?'swimming':'walking'):'flying',state);
 const usesSpeed=distance==='speed';
 const budget=usesSpeed?speed*statusRestrictions(target).movementMultiplier:distance;
 let position=start,spent=0;
 for(let step=1;step*5<=budget;step++){
  const next={...start,x:start.x+5*Math.round(dx*step/length),y:start.y+5*Math.round(dy*step/length)};
  const tile=state.battlefieldTerrain?.[next.x+','+next.y];
  if(!boardPosition(next,100)||tile==='wall'||tile==='blocked'||state.combatants.some(p=>p.id!==target.id&&p.currentHP>0&&samePosition(p.position,next)&&(p.kind==='pokemon'?p.deployment==='active':state.rules.trainerParticipation)))break;
  const difficult=walking&&(tile==='difficult'||tile==='water'&&!canSwim)||insideSmog(state,next);
  spent+=usesSpeed&&difficult?10:5;
  if(spent>budget)break;
  position=next;
 }
 return position===start?target:{...target,position};
}
