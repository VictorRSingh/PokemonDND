import type {EncounterState,Position} from './types';
import type {PersistentZone} from './persistent-zones';
export const smokeDirections=['north','northeast','east','southeast','south','southwest','west','northwest'] as const;
export type SmokeDirection=typeof smokeDirections[number];
const vectors:Record<SmokeDirection,readonly [number,number]>={north:[0,-1],northeast:[1,-1],east:[1,0],southeast:[1,1],south:[0,1],southwest:[-1,1],west:[-1,0],northwest:[-1,-1]};
export function smokeCoordinates(z:PersistentZone,p:Position){
 const [x,y]=vectors[z.direction!],length=Math.hypot(x,y),dx=p.x-z.point.x,dy=p.y-z.point.y;
 return {along:(dx*x+dy*y)/length,side:(dy*x-dx*y)/length};
}
export function smokeContains(z:PersistentZone,p:Position){if(z.kind!=='smokescreen'||!z.direction||z.point.elevation!==p.elevation)return false;const {along,side}=smokeCoordinates(z,p);return along>=0&&along<=60&&Math.abs(side)<=2.5;}
export function activeSmokeWalls(s:EncounterState){
 // The owner's concentration expires at the start of its turn in the expiry round.
 return (s.zones??[]).filter(z=>z.kind==='smokescreen'&&z.direction&&s.combatants.some(c=>c.id===z.ownerId&&c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.modifiers?.some(m=>m.kind==='smokescreen')));
}
export function smokeObscures(s:EncounterState,a?:Position,b?:Position){
 if(!a||!b)return false;
 return activeSmokeWalls(s).some(z=>{
  if(a.elevation!==z.point.elevation||b.elevation!==z.point.elevation)return false;
  const x=smokeCoordinates(z,a),y=smokeCoordinates(z,b);
  if(x.side*y.side>=0)return false;
  const along=x.along+(y.along-x.along)*x.side/(x.side-y.side);
  return along>=0&&along<=60;
 });
}
export function clearExpiredSmokeBlind(s:EncounterState):EncounterState{
 const zones=activeSmokeWalls(s);
 return {...s,combatants:s.combatants.map(c=>c.modifiers?.some(m=>m.kind==='flash-blind'&&m.moveId==='smokescreen')?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='flash-blind'||m.moveId!=='smokescreen'||zones.some(z=>z.id===m.targetId))}:c)};
}
