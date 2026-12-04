import {smokeContains,type SmokeDirection} from './smoke-geometry';
import {fieldSaveAbility} from './battle-fields';
import type { EncounterState, Position } from './types';
import type { DamageType } from '../data/types';
import { areaPreview } from './targeting';
import type { GameDataRegistry } from '../data/registry';
import { effectiveDefensivePokemonTypes,effectiveTypeMultiplier } from './effective-types';
import { moveDamageAfterDefense } from './defensive-effects';
import { applyDamage, concentrationDamage } from './moves/mechanics';
import { restoreRandom } from './random';
import { rollDice } from './dice';
import { diceOwner, diceLabel } from './random';
import { getAbilityModifier } from './ability-scores';
import { getProficiencyBonus } from './progression';
import { effectiveScores, saveBoost } from './advanced-modifiers';
import { concentrationAdvantage, concentrationRollDice } from './concentration';
import { statusDisadvantages } from './status-rules';
import { rollD20 } from './d20';
import { inflictStatus } from './moves/mechanics';

export type PersistentZoneKind = 'diamond-storm'|'hail'|'sandstorm'|'magma-storm'|'sludge-bomb'|'smokescreen'|'misty-terrain'|'electric-terrain'|'grassy-terrain'|'psychic-terrain'|'rototiller'|'gravity'|'magic-room'|'wonder-room'|'ion-deluge';
export type PersistentZone = {
 readonly id:string; readonly kind:PersistentZoneKind; readonly ownerId:string;
 readonly point:Position; readonly radius:number; readonly direction?:SmokeDirection; readonly expiresRound:number;
 readonly createdTurn:number; readonly concentration:boolean;
 readonly triggered:readonly {combatantId:string;turn:number}[];
 readonly damage?:{type:Exclude<DamageType,'typeless'>;dice?:string;bonus?:number;flat?:number;dc?:number;excludedTypes?:readonly Exclude<DamageType,'typeless'>[];save?:'con';halfOnSave?:boolean};
 readonly poisonOnSaveFailure?:boolean;
 readonly saveDC?:number;
 readonly acBonus?:number;
};

export function activeZones(s:EncounterState):readonly PersistentZone[]{
 const round=s.turn?.round??0;
 return (s.zones??[]).filter(z=>{
  if(z.kind==='sludge-bomb'?round>z.expiresRound:z.kind!=='smokescreen'&&round>=z.expiresRound)return false;
  if(!z.concentration)return true;
  const owner=s.combatants.find(c=>c.id===z.ownerId);
  return !!owner&&owner.currentHP>0&&(owner.kind!=='pokemon'||owner.deployment==='active')&&(!z.concentration||!!owner.modifiers?.some(m=>m.kind===z.kind));
 });
}

export function expireSludgeAtTurnStart(s:EncounterState,ids:readonly string[]):EncounterState{
 const zones=s.zones?.filter(z=>z.kind!=='sludge-bomb'||z.expiresRound>(s.turn?.round??0)||!ids.includes(z.ownerId));
 return zones?.length===s.zones?.length?s:{...s,zones};
}

export function zoneContains(s:EncounterState,z:PersistentZone,position:Position|undefined):boolean{
 return z.kind==='smokescreen'?!!position&&smokeContains(z,position):s.rules.battlefield!=='grid'||!!position&&areaPreview(z.point,position,z.radius);
}

export function createZone(s:EncounterState,zone:PersistentZone):EncounterState{
 if(s.status!=='active'||!s.turn||!zone.id||!zone.ownerId||!Number.isSafeInteger(zone.expiresRound)||zone.expiresRound<=s.turn.round||!Number.isFinite(zone.radius)||zone.radius<0)throw new Error('Invalid persistent zone');
 const owner=s.combatants.find(c=>c.id===zone.ownerId);if(!owner||owner.kind!=='pokemon'||zone.concentration&&(owner.currentHP<=0||owner.deployment!=='active'))throw new Error('Invalid zone owner');
 const zones=activeZones(s).filter(z=>z.id!==zone.id&&!(z.ownerId===zone.ownerId&&z.kind===zone.kind));
 return {...s,zones:[...zones,zone]};
}

export function markZoneTrigger(z:PersistentZone,combatantId:string,turn:number):PersistentZone{
 if(z.triggered.some(t=>t.combatantId===combatantId&&t.turn===turn))return z;
 return {...z,triggered:[...z.triggered,{combatantId,turn}]};
}

export function zoneAlreadyTriggered(z:PersistentZone,combatantId:string,turn:number):boolean{
 return z.triggered.some(t=>t.combatantId===combatantId&&t.turn===turn);
}

export function clearZonesForOwner(s:EncounterState,ownerId:string):EncounterState{
 const zones=(s.zones??[]).filter(z=>z.ownerId!==ownerId||!z.concentration);
 return zones.length===s.zones?.length?s:{...s,zones};
}

export function clearZones(s:EncounterState,kinds?:readonly PersistentZoneKind[]):EncounterState{
 const zones=(s.zones??[]).filter(z=>kinds&&!kinds.includes(z.kind));
 return zones.length===s.zones?.length?s:{...s,zones};
}

export function clearZonesInRadius(s:EncounterState,center:Position,radius:number):EncounterState{
 const zones=(s.zones??[]).filter(z=>s.rules.battlefield==='grid'&&(z.point.elevation!==center.elevation||Math.max(Math.abs(z.point.x-center.x),Math.abs(z.point.y-center.y))>z.radius+radius));
 return zones.length===(s.zones??[]).length?s:{...s,zones};
}

/** Resolve entry or turn-start triggers in stable zone order, preserving replay state. */
export function triggerZones(s:EncounterState,combatantId:string,registry:GameDataRegistry,entry=false):EncounterState{
 if(!activeZones(s).length)return s;
 const target=s.combatants.find(c=>c.id===combatantId);if(!target||target.currentHP<=0||(target.kind==='pokemon'&&target.deployment!=='active'))return s;
 const turn=s.turnNumber??1,rng=restoreRandom(s.rngState);let state=s;
 const zones=[...activeZones(s)].sort((a,b)=>a.id.localeCompare(b.id));
 for(const zone of zones){
  if(zone.kind==='smokescreen')continue;
  const current=state.combatants.find(c=>c.id===combatantId);if(!current||current.currentHP<=0)break;
  if(!zoneContains(state,zone,current.position)||zoneAlreadyTriggered(zone,combatantId,turn))continue;
  const nextZone=markZoneTrigger(zone,combatantId,turn);
  state={...state,zones:(state.zones??[]).map(z=>z.id===zone.id?nextZone:z)};
  if(zone.poisonOnSaveFailure&&current.kind==='pokemon'){
   const species=registry.getSpecies(current.pokemon.speciesId);if(!species)throw Error('Unknown species');
   const fieldAbility=fieldSaveAbility(state,current,'con');
  const score=effectiveScores(current)[fieldAbility],bonus=getAbilityModifier(score)+(species.savingThrows.includes(fieldAbility)?getProficiencyBonus(current.level):0)+saveBoost(current);
   const save=diceOwner(current.name,'sludge-bomb'+' '+fieldAbility.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(current,'save'),disadvantage:statusDisadvantages(current,'save',fieldAbility),bonusDice:concentrationRollDice(current,'save',state)},'digital')).total;
   if(save<(zone.saveDC??10)){
    const poisoned=inflictStatus(current,'poisoned',zone.ownerId,state,registry);
    state={...state,combatants:state.combatants.map(c=>c.id===poisoned.id?poisoned:c),environmentEvents:[...(state.environmentEvents??[]),`${current.name}: sludge-bomb CON ${save} vs DC ${zone.saveDC??10} failed; poisoned` ]};
   }else state={...state,environmentEvents:[...(state.environmentEvents??[]),`${current.name}: sludge-bomb CON ${save} vs DC ${zone.saveDC??10} succeeded` ]};
  }
  if(!zone.damage)continue;
  let amount=zone.damage.flat??0;
  if(zone.damage.dice){const [count,sides]=zone.damage.dice.split('d').map(Number);amount=diceOwner(state.combatants.find(c=>c.id===zone.ownerId)?.name??zone.ownerId,zone.kind+' recurring damage',()=>diceLabel(zone.damage!.dice!,()=>rollDice({count,sides,modifier:zone.damage!.bonus??0},rng,'digital'))).total;}
  let multiplier=1;
  if(current.kind==='pokemon'){
   const species=registry.getSpecies(current.pokemon.speciesId);if(!species)throw Error('Unknown species');
   if(zone.damage.excludedTypes?.some(t=>effectiveDefensivePokemonTypes(current,species.types).includes(t)))continue;
   multiplier=effectiveTypeMultiplier(zone.damage.type,current,species,registry);
  }
  let save:number|undefined;
  if(zone.damage.save&&current.kind==='pokemon'){
   const species=registry.getSpecies(current.pokemon.speciesId);if(!species)throw Error('Unknown species');
   const ability=fieldSaveAbility(state,current,zone.damage.save),score=effectiveScores(current)[ability];
   const bonus=getAbilityModifier(score)+(species.savingThrows.includes(ability)?getProficiencyBonus(current.level):0)+saveBoost(current);
   save=diceOwner(current.name,zone.kind+' '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(current,'save'),disadvantage:statusDisadvantages(current,'save',ability),bonusDice:concentrationRollDice(current,'save',state)},'digital')).total;
  }
  amount=Math.floor(amount*multiplier);
  if(save!==undefined&&zone.damage.dc!==undefined&&save>=zone.damage.dc&&zone.damage.halfOnSave)amount=Math.floor(amount/2);
  amount=moveDamageAfterDefense(current,amount,zone.damage.type,multiplier,state);
  const updated=current.kind==='pokemon'
   ?concentrationDamage(applyDamage(current,amount,true,state,zone.ownerId),amount,rng,registry,state)
   :{...current,temporaryHP:Math.max(0,current.temporaryHP-Math.min(current.temporaryHP,amount)),currentHP:Math.max(0,current.currentHP-Math.max(0,amount-current.temporaryHP))};
  state={...state,combatants:state.combatants.map(c=>c.id===updated.id?updated:c),environmentEvents:[...(state.environmentEvents??[]),`${current.name}: ${zone.kind} (${amount} damage${save===undefined?'':`, save ${save} vs DC ${zone.damage.dc}`}${entry?' on entry':' at turn start'})`]};
 }
 return {...state,rngState:rng.snapshot(),zones:activeZones(state)};
}
