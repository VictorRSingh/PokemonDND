import {recordDamage} from './damage-history';
import {diceOwner,restoreRandom} from './random';
import {damageAfterDefense} from './defensive-effects';
import type { Combatant, EncounterState } from './types';
import type { GameDataRegistry } from '../data/registry';
import {isGrounded} from './grounding';
import type {DamageType} from '../data/types';
import {effectivePokemonTypes} from './effective-types';
import {gravityActive} from './gravity-field';
export const weatherKinds=['clear','sun','rain','sandstorm','hail','snow'] as const;
export const terrainKinds=['none','electric','grassy','misty','psychic'] as const;
export type Weather=typeof weatherKinds[number];
export function weatherBallType(weather:Weather):DamageType{return weather==='sun'?'fire':weather==='rain'?'water':weather==='sandstorm'?'rock':weather==='hail'||weather==='snow'?'ice':'normal';}
export type FieldTerrain=typeof terrainKinds[number];
export interface Environment { readonly weather:Weather; readonly terrain:FieldTerrain; readonly weatherUntil:number; readonly terrainUntil:number }
export const emptyEnvironment:Environment={weather:'clear',terrain:'none',weatherUntil:0,terrainUntil:0};
export function setEnvironment(s:EncounterState,version:number,kind:'weather'|'terrain',value:string,rounds:number):EncounterState {
 if(s.status!=='active'||!s.turn||s.version!==version||!Number.isSafeInteger(rounds)||rounds<1||rounds>100)throw new Error('Invalid environment update');
 if(!s.rules[kind])throw new Error(`${kind} disabled by rules`);
 if(!(kind==='weather'?weatherKinds:terrainKinds).some(x=>x===value))throw new Error('Invalid environment kind');
 const env=s.environment??emptyEnvironment;
 return {...s,version:version+1,environment:{...env,[kind]:value,[kind==='weather'?'weatherUntil':'terrainUntil']:s.turn.round+rounds}};
}
export function environmentAt(s:EncounterState):Environment {const e=s.environment??emptyEnvironment;const round=s.turn?.round??0;return {...e,weather:s.rules.weather&&round<e.weatherUntil?e.weather:'clear',terrain:s.rules.terrain&&round<e.terrainUntil?e.terrain:'none'};}

function inTerrainZone(s:EncounterState,c:Combatant,kind:'electric-terrain'|'misty-terrain'|'psychic-terrain'|'rototiller'|'grassy-terrain',registry?:GameDataRegistry){
 const round=s.turn?.round??0;
 return (s.zones??[]).some(z=>{
  if(z.kind!==kind||round>=z.expiresRound)return false;
  if(kind==='psychic-terrain'&&z.createdTurn>=(s.turnNumber??1))return false;
  if(z.concentration){const owner=s.combatants.find(x=>x.id===z.ownerId);if(!owner||owner.currentHP<=0||owner.kind==='pokemon'&&owner.deployment!=='active'||!owner.modifiers?.some(m=>m.kind===z.kind))return false;}
  if(s.rules.battlefield!=='grid')return true;
  return !!c.position&&c.position.elevation===z.point.elevation&&Math.max(Math.abs(c.position.x-z.point.x),Math.abs(c.position.y-z.point.y))<=z.radius;
 });
}

export function grassyTerrainAt(s:EncounterState,caster:Combatant):boolean{
 return s.rules.terrain&&(environmentAt(s).terrain==='grassy'||inTerrainZone(s,caster,'grassy-terrain'));
}

/** Doubles only the MOVE score contribution for a matching grounded user inside terrain cast as an area zone. */
export function grassyMovePowerMultiplier(s:EncounterState,actor:Combatant,type:string,registry:GameDataRegistry|undefined,moveModifier:number){
 return type==='grass'&&moveModifier>0&&s.rules.terrain&&actor.kind==='pokemon'&&isGrounded(s,actor,registry)&&inTerrainZone(s,actor,'grassy-terrain',registry)?2:1;
}
export function groundedForElectricTerrain(s:EncounterState,actor:Combatant,registry?:GameDataRegistry):boolean{
 return actor.kind==='pokemon'&&isGrounded(s,actor,registry)&&((actor.speed.flying??0)===0||gravityActive(s,actor)||!!actor.modifiers?.some(m=>m.kind==='grounded'));
}

export function terrainMovePowerMultiplier(s:EncounterState,actor:Combatant,type:string,registry?:GameDataRegistry,moveModifier?:number){
 if(actor.kind!=='pokemon'||!isGrounded(s,actor,registry))return 1;
 if(type==='electric'&&(moveModifier===undefined||moveModifier>0)&&groundedForElectricTerrain(s,actor,registry)&&inTerrainZone(s,actor,'electric-terrain',registry))return 2;
 return grassyMovePowerMultiplier(s,actor,type,registry,moveModifier??0);
}

/** Rototiller doubles only the STAB portion for Grass-type users making Grass moves. */
export function terrainStabMultiplier(s:EncounterState,actor:Combatant,type:string,registry?:GameDataRegistry){
 if(actor.kind!=='pokemon'||type!=='grass')return 1;
 const types=effectivePokemonTypes(actor,registry?.getSpecies(actor.pokemon.speciesId)?.types??[]);
 return types.includes('grass')&&inTerrainZone(s,actor,'rototiller',registry)?2:1;
}

export function terrainPreventsBonusAction(s:EncounterState,actor:Combatant,registry?:GameDataRegistry){
 return actor.kind==='pokemon'&&isGrounded(s,actor,registry)&&inTerrainZone(s,actor,'psychic-terrain',registry);
}

export function environmentMultiplier(s:EncounterState,actor:Combatant,target:Combatant,type:string,registry?:GameDataRegistry):number {const e=environmentAt(s);let n=1;if(e.weather==='sun')n*=type==='fire'?1.5:type==='water'?0.5:1;if(e.weather==='rain')n*=type==='water'?1.5:type==='fire'?0.5:1;if(isGrounded(s,actor,registry)&&((e.terrain==='electric'&&type==='electric')||(e.terrain==='grassy'&&type==='grass')||(e.terrain==='psychic'&&type==='psychic')))n*=1.3;if(isGrounded(s,target,registry)&&e.terrain==='misty'&&type==='dragon')n*=0.5;return n;}
export function environmentStatusImmune(s:EncounterState,c:Combatant,kind:string,registry?:GameDataRegistry):boolean {const t=environmentAt(s).terrain;if(!isGrounded(s,c,registry))return false;return t==='electric'&&kind==='asleep'||t==='misty'&&['asleep','confused','burned','poisoned','paralyzed','frozen'].includes(kind)||inTerrainZone(s,c,'electric-terrain',registry)&&kind==='asleep'&&groundedForElectricTerrain(s,c,registry)||inTerrainZone(s,c,'misty-terrain',registry)&&['asleep','confused','burned','poisoned','paralyzed','frozen'].includes(kind);}
export function tickEnvironment(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState {const e=environmentAt(s);const events:string[]=[];const combatants=s.combatants.map(c=>{if(!ids.includes(c.id)||c.currentHP<=0||(c.kind==='pokemon'&&c.deployment!=='active'))return c;let hp=c.currentHP,temp=c.temporaryHP,damaged=false;const types:readonly string[]|undefined=c.kind==='pokemon'?registry?.getSpecies(c.pokemon.speciesId)?.types:[];const unit=Math.max(1,Math.floor(c.maximumHP/16));const hurt=(amount:number,label:string)=>{amount=damageAfterDefense(c,amount);if(amount>0)damaged=true;const absorbed=Math.min(temp,amount);temp-=absorbed;hp=Math.max(0,hp-amount+absorbed);events.push(`${c.name}: ${label} (${amount} damage)`);};if(types&&(e.weather==='sandstorm'&&!types.some(t=>['rock','ground','steel'].includes(t))||e.weather==='hail'&&!types.includes('ice')))hurt(unit,e.weather);if(hp>0&&isGrounded(s,c,registry)&&c.position&&s.battlefieldTerrain?.[`${c.position.x},${c.position.y}`]==='hazard')hurt(unit,'hazard');if(hp>0&&isGrounded(s,c,registry)&&e.terrain==='grassy'){const healed=Math.min(unit,c.maximumHP-hp);hp+=healed;if(healed)events.push(`${c.name}: grassy terrain (+${healed} HP)`);}return {...(damaged&&c.kind==='pokemon'?recordDamage(c,s):c),...(damaged?{workUpActivity:true}:{}),currentHP:hp,temporaryHP:temp};});return {...s,combatants,environmentEvents:events};}

/** Handbook Grassy Terrain: heal every living creature in the zone on its own turn end, once even when zones overlap. */
export function tickGrassyTerrain(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!s.rules.terrain||!s.zones?.some(z=>z.kind==='grassy-terrain'))return s;
 const rng=restoreRandom(s.rngState),events=[...(s.environmentEvents??[])];
 const combatants=s.combatants.map(c=>{
  if(!ids.includes(c.id)||c.currentHP<=0||c.currentHP>=c.maximumHP||c.kind==='pokemon'&&c.deployment!=='active'||!inTerrainZone(s,c,'grassy-terrain',registry))return c;
  const roll=diceOwner(c.name,'Grassy Terrain healing d4',()=>rng.nextInt(1,4)),healed=Math.min(roll,c.maximumHP-c.currentHP);
  events.push(c.name+': Grassy Terrain (+'+healed+' HP)');return {...c,currentHP:c.currentHP+healed};
 });
 return {...s,combatants,rngState:rng.snapshot(),environmentEvents:events};
}
