import type {GameDataRegistry} from '../data/registry';
import {compiledAreaMoves} from './compiled-area-moves';
import type {AbilityKey,DamageType} from '../data/types';
import type {EncounterState,PokemonCombatant,Position,NonvolatileStatus,VolatileStatus} from './types';
import {boardPosition} from './v2/placement';
import {areaPreview,tacticalCover} from './targeting';
import {phaseState} from './phase-state';
import {effectivePokemonTypes} from './effective-types';
export type AreaRule={radius:number;pointRange?:number;height?:number;lineWidth?:number;cone?:boolean;roundMoveBonus?:boolean;push?:number|'speed';recharge?:'attacks'|'same-move';charge?:boolean;type:DamageType;ability?:AbilityKey;dice?:readonly string[];randomDamage?:readonly {min:number;max:number;dice:string}[];fixed?:number;half?:boolean;nextOffensePenalty?:boolean;cure?:boolean;resetAll?:boolean;explosion?:boolean;sleepPool?:boolean;cloud?:'poison-gas'|'smog';sport?:'mud-sport'|'water-sport';statusOnly?:boolean;status?:NonvolatileStatus|VolatileStatus|'next-attack-disadvantage'|'prone';margin?:number;doubleMoveMargin?:number;doubleMoveSunlight?:boolean;cureBurn?:boolean;sharedType?:boolean;drain?:boolean;doublePoison?:boolean;thawUser?:boolean;automatic?:boolean;requiresSleep?:boolean;preserveSleep?:boolean;sleepingTargetsOnly?:boolean;includeCaster?:boolean;ignoreAbilities?:boolean;doubleStabFull?:boolean;burrowDouble?:boolean;difficultTerrainRadius?:number;switchLockOnFailure?:boolean;allowRaised?:boolean;groundOnFailure?:boolean;rider?:'ac-penalty'|'expose'|'blind'|'screech'|'tearful-look'|'tri-status'|'flinch-duration';recoilShared?:number;halfNextAttack?:boolean;selfDestruct?:boolean;timedDuration?:string;casterRange?:boolean;melee?:boolean;releaseBindings?:boolean;ragePowder?:boolean;perishSong?:boolean};
export const areaMoves:Readonly<Record<string,AreaRule>>=Object.freeze({...compiledAreaMoves,
 whirlwind:{radius:5,type:'normal',ability:'str',statusOnly:true,status:'prone'},
 'roar-of-time':{radius:40,type:'dragon',ability:'wis',dice:['5d6','4d10','6d10','8d12'],half:true,recharge:'attacks'},
 'spacial-rend':{radius:50,type:'dragon',ability:'con',dice:['5d6','4d10','6d10','8d12'],half:true},
 'burn-up':{radius:5,pointRange:15,type:'fire',ability:'dex',dice:['5d4','3d10','5d8','8d8'],half:true,status:'burned'},
 nightmare:{radius:60,type:'ghost',automatic:true,preserveSleep:true,sleepingTargetsOnly:true,includeCaster:true,dice:['3d6','4d6','5d6','6d6']},
 judgment:{radius:40,pointRange:100,type:'normal',ability:'dex',dice:['5d6','4d10','6d10','8d12'],half:true},
 'techno-blast':{radius:80,pointRange:80,lineWidth:5,type:'normal',ability:'dex',dice:['3d10','3d8','4d10','7d8'],half:true},
 earthquake:{radius:20,type:'ground',ability:'dex',dice:['4d4','2d12','4d8','8d6'],half:true,status:'prone',includeCaster:true,burrowDouble:true,difficultTerrainRadius:20},
 magnitude:{radius:30,type:'ground',ability:'dex',half:true,includeCaster:true,burrowDouble:true,randomDamage:[{min:1,max:5,dice:'1d4'},{min:6,max:15,dice:'1d8'},{min:16,max:35,dice:'1d10'},{min:36,max:65,dice:'1d12'},{min:66,max:85,dice:'2d6'},{min:86,max:95,dice:'2d8'},{min:96,max:100,dice:'2d12'}]},
 'thousand-waves':{radius:60,pointRange:60,cone:true,type:'ground',ability:'dex',dice:['2d8','2d8','2d8','2d8'],half:true,switchLockOnFailure:true}
 ,'thousand-arrows':{radius:30,pointRange:100,type:'ground',ability:'dex',dice:['2d8','2d10','3d10','4d12'],half:true,includeCaster:true,allowRaised:true,groundOnFailure:true}
});
export function validAreaPoint(s:EncounterState,from:Position,point:Position,range:number,directional=false){
 return (!directional||from.x!==point.x||from.y!==point.y||from.elevation!==point.elevation)&&boardPosition(point,100)&&Math.max(Math.abs(from.x-point.x),Math.abs(from.y-point.y),Math.abs(from.elevation-point.elevation))<=range
  &&s.battlefieldTerrain?.[point.x+','+point.y]!=='wall'&&tacticalCover(s,from,point)!=='full';
}
export const directionalArea=(rule:AreaRule|undefined)=>!!(rule?.lineWidth||rule?.cone);
export function areaContains(caster:Position,point:Position|undefined,target:Position,rule:AreaRule){
 if(directionalArea(rule)&&point){
  const dx=point.x-caster.x,dy=point.y-caster.y,dz=point.elevation-caster.elevation;
  const lengthSquared=dx*dx+dy*dy+dz*dz;
  const x=target.x-caster.x,y=target.y-caster.y,z=target.elevation-caster.elevation;
  const projection=(x*dx+y*dy+z*dz)/lengthSquared;
  if(!(projection>0)||projection*Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz))>rule.radius)return false;
  const width=rule.cone?projection*Math.sqrt(lengthSquared):rule.lineWidth!;
  return Math.hypot(x-projection*dx,y-projection*dy,z-projection*dz)<=width/2;
 }
 const origin=point??caster;
 if(rule.height===undefined)return areaPreview(origin,target,rule.radius);
 return target.elevation>=origin.elevation&&target.elevation<=origin.elevation+rule.height
  &&areaPreview(origin,{...target,elevation:origin.elevation},rule.radius);
}
function areaCombatantTypes(combatant:PokemonCombatant,registry:GameDataRegistry){
 const species=registry.getSpecies(combatant.pokemon.speciesId);
 return species?effectivePokemonTypes(combatant,species.types):[];
}

export function areaTargets(s:EncounterState,actor:PokemonCombatant,rule:AreaRule,registry:GameDataRegistry,point?:Position):PokemonCombatant[]{
 const center=rule.resetAll?actor.position:point??actor.position;
 const origin=directionalArea(rule)?actor.position:center;
 if(rule.melee){const size=registry.getSpecies(actor.pokemon.speciesId)?.size;rule={...rule,radius:size==='huge'||size==='gargantuan'?10:5};}
 const types=rule.sharedType?areaCombatantTypes(actor,registry):undefined;
 return s.combatants.filter((p):p is PokemonCombatant=>p.kind==='pokemon'&&p.deployment==='active'&&p.currentHP>0&&(!phaseState(p)||!!rule.burrowDouble&&phaseState(p)?.moveId==='dig')&&(!p.modifiers?.some(m=>m.kind==='burrowed')||!!rule.burrowDouble)&&
 !p.modifiers?.some(m=>m.kind==='ethereal')&& (rule.resetAll||rule.perishSong|| (rule.cure||rule.sport?p.sideId===actor.sideId:rule.pointRange!==undefined&&!directionalArea(rule)||rule.includeCaster||p.id!==actor.id))&&
 (!rule.sleepingTargetsOnly||p.volatile.some(m=>m.kind==='asleep'))&&
 (!types||areaCombatantTypes(p,registry).some(type=>types.includes(type)))&&
 (rule.perishSong&&p.id===actor.id||s.rules.battlefield!=='grid'||!!actor.position&&!!origin&&!!p.position&&areaContains(actor.position,rule.resetAll?undefined:point,p.position,rule)&&tacticalCover(s,origin,p.position)!=='full')).sort((a,b)=>a.id.localeCompare(b.id));
}

export type PoisonCloud={
 readonly moveId:'poison-gas'|'smog';
 readonly ownerId:string;
 readonly point?:Position;
 readonly expiresRound:number;
 readonly dice:string;
 readonly dc:number;
 readonly damageBonus:number;
};

export function activePoisonClouds(s:EncounterState){
 const round=s.turn?.round??0;
 return (s.poisonClouds??[]).filter(cloud=>{
  const owner=s.combatants.find(p=>p.id===cloud.ownerId);
  const active=owner?.kind==='pokemon'&&owner.currentHP>0&&owner.deployment==='active';
  if(cloud.moveId==='poison-gas')return active&&round<=cloud.expiresRound&&owner.modifiers?.some(effect=>effect.kind==='poison-gas');
  return active?round<=cloud.expiresRound:round<cloud.expiresRound;
 });
}

export function insidePoisonCloud(s:EncounterState,cloud:PoisonCloud,position:Position|undefined){
 return s.rules.battlefield!=='grid'||!!cloud.point&&!!position&&areaPreview(cloud.point,position,areaMoves[cloud.moveId].radius)&&tacticalCover(s,cloud.point,position)!=='full';
}

export function insideSmog(s:EncounterState,position:Position|undefined){
 return activePoisonClouds(s).some(cloud=>cloud.moveId==='smog'&&insidePoisonCloud(s,cloud,position));
}
