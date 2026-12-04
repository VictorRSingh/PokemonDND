import {absorbSubstitute,substituteBlocksStatus} from '../substitute';
import {markDestinyBondFaint} from '../destiny-bond';
import {fieldSaveAbility} from '../battle-fields';
import { recordDamage } from "../damage-history";
import { concentrationAdvantage, concentrationRollDice, protectedBy, concentration, concentrating, stopConcentration, uproarPreventsSleep } from "../concentration";
import { effectiveScores, saveBoost, recordActivity, withoutWorkUp } from "../advanced-modifiers";
import { damageAfterDefense } from "../defensive-effects";
import { environmentStatusImmune } from "../environment";
import { getAbilityModifier } from "../ability-scores";
import { passiveStatusImmune } from "../ability-effects";
import type { GameDataRegistry } from "../../data/registry";
import { grantNextRoll, nextOffensePenalty, type NextRollKind } from "../next-attack-effects";
import type { EncounterState, PokemonCombatant, Position, NonvolatileStatus } from "../types";
import { restoreRandom, diceOwner } from "../random";
import { rollD20 } from "../d20";
import { getProficiencyBonus } from "../progression";
import { statusRestrictions, statusDisadvantages } from "../status-rules";

export function freeze<T>(v:T):T {if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}

export function active(s:EncounterState,v:number){if(s.status!=='active'||s.version!==v)throw new Error('Invalid state or stale version');}

export function pokemon(s:EncounterState,id:string):PokemonCombatant {const p=s.combatants.find(c=>c.id===id);if(!p||p.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0)throw new Error('Unavailable Pokémon');return p;}

export function battlefieldDistance(a:Position,b:Position){for(const n of [...Object.values(a),...Object.values(b)])if(!Number.isSafeInteger(n))throw new Error('Invalid position');return Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.elevation-b.elevation));}

export function withHeldItem(p:PokemonCombatant,itemId:string|undefined):PokemonCombatant{
 const {heldItemId,...pokemon}=p.pokemon;
 return {...p,pokemon:itemId===undefined?pokemon:{...pokemon,heldItemId:itemId}};
}

export function inflictStatus(p:PokemonCombatant,kind:NonvolatileStatus|import('../types').VolatileStatus,sourceId:string,s:EncounterState,registry:GameDataRegistry){return kind==='asleep'||kind==='confused'||kind==='flinched'?applyVolatile(p,kind,sourceId,s.turn!.round,s,registry):applyNonvolatile(p,kind,sourceId,s.turn!.round,registry,s);}

export function grantTargetNextRoll(target:PokemonCombatant,kind:NextRollKind){
 return (kind==='next-attack-disadvantage'||kind===nextOffensePenalty)&&protectedBy(target,'mist')?target:grantNextRoll(target,kind);
}

export function startRecharge(actor:PokemonCombatant,rule:'attacks'|'same-move',moveId:string,round:number):PokemonCombatant{
 const kind=rule==='attacks'?'attack-recharge':'move-recharge';
 const modifiers=(actor.modifiers??[]).filter(m=>m.kind!==kind||kind==='move-recharge'&&m.moveId!==moveId);
 return {...actor,modifiers:[...modifiers,{kind,moveId,expiresRound:round+1,expiresOnTurn:true,expiresAtEnd:true}]};
}

import {damageBerry} from '../berry-effects';
export function applyDamage(p:PokemonCombatant,amount:number,alreadyAdjusted=false,state?:EncounterState,sourceId?:string,attackType?:import('../../data/types').DamageType,recordAttackType=true):PokemonCombatant {if(!alreadyAdjusted)amount=damageAfterDefense(p,amount);if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Invalid damage');const berry=damageBerry(p,amount,attackType,state);p=berry.pokemon;amount=berry.amount;const duplicate=absorbSubstitute(p,amount);p=duplicate.pokemon;amount=duplicate.amount;const absorbed=Math.min(p.temporaryHP,amount);let next={...p,temporaryHP:p.temporaryHP-absorbed,currentHP:Math.max(0,p.currentHP-(amount-absorbed))};if(amount>0&&next.modifiers?.some(m=>m.kind==='bide'))next={...next,modifiers:next.modifiers.map(m=>m.kind==='bide'&&(m.amount===0||p.level>=10&&state?.turn&&state.turn.round<=(m.appliedRound??state.turn.round)+2)?{...m,damageBonus:(m.damageBonus??0)+amount}:m)};if(state&&(next.currentHP<p.currentHP||next.temporaryHP<p.temporaryHP))next=recordDamage(next,state,sourceId,recordAttackType?attackType:undefined);next=markDestinyBondFaint(p,next,amount,attackType);return freeze(amount>0?(next.currentHP===0?withoutWorkUp(recordActivity(next)):recordActivity(next)):next);}

export function applyNonvolatile(p:PokemonCombatant,kind:NonvolatileStatus,sourceId:string,round:number,registry:GameDataRegistry,state?:EncounterState){if(substituteBlocksStatus(p,sourceId)||protectedBy(p,'safeguard')||state&&(environmentStatusImmune(state,p,kind,registry)||passiveStatusImmune(state,p,kind,registry)))return p;const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw new Error('Unknown species');const immune=kind==='burned'?['fire']:kind==='poisoned'?['poison','steel']:kind==='frozen'?['ice']:['electric'];if(p.nonvolatile||((p.statusGrace?.[kind]??0)>0)||species.types.some(t=>immune.includes(t)))return p;const next={...p,nonvolatile:{kind,sourceId,appliedRound:round}};return freeze(kind==='frozen'?stopConcentration(withoutWorkUp(next)):next);}

export function battleOutcome(s:EncounterState){if(s.status==='completed'&&s.result)return {finished:true,winner:s.result.winner};const sides=[...new Set(s.combatants.filter(c=>c.kind==='pokemon').map(c=>c.sideId))];const alive=sides.filter(side=>s.combatants.some(c=>c.kind==='pokemon'&&c.sideId===side&&c.currentHP>0));return alive.length<=1?{finished:true,winner:alive[0]??null}:{finished:false,winner:null};}

export function knockProne(p:PokemonCombatant):PokemonCombatant{return p.modifiers?.some(m=>m.kind==='prone')?p:{...p,modifiers:[...(p.modifiers??[]),{kind:'prone',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};}

export function concentrationDamage(p:PokemonCombatant,amount:number,rng:ReturnType<typeof restoreRandom>,registry:GameDataRegistry,s?:EncounterState):PokemonCombatant{
 if(!concentration(p))return p;
 if(p.currentHP<=0||statusRestrictions(p).incapacitated)return stopConcentration(p);
 if(amount<=0)return p;
 const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw Error('Unknown species');
 const fieldAbility=fieldSaveAbility(s,p,'con');
  const dc=Math.max(10,Math.floor(amount/2)),bonus=getAbilityModifier(effectiveScores(p)[fieldAbility])+(species.savingThrows.includes(fieldAbility)?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
 const roll=diceOwner(p.name,'Concentration'+' '+fieldAbility.toUpperCase()+' save vs DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:statusDisadvantages(p,'save',fieldAbility),bonusDice:concentrationRollDice(p,'save',s)},'digital'));
 return roll.total>=dc?p:stopConcentration(p);
}

export function statusFace(s:EncounterState,rng:ReturnType<typeof restoreRandom>,sides:number,manual?:number){if(s.rules.rollMode==='manual'){if(!Number.isInteger(manual)||manual!<1||manual!>sides)throw new Error('Manual status roll required');return manual!;}if(manual!==undefined)throw new Error('Manual rolls disabled');return rng.nextInt(1,sides);}

export function applyVolatile(p:PokemonCombatant,kind:import('../types').VolatileStatus,sourceId:string,round:number,state?:EncounterState,registry?:GameDataRegistry){if(substituteBlocksStatus(p,sourceId)||protectedBy(p,'safeguard')||state&&(kind==='asleep'&&uproarPreventsSleep(state,p)||environmentStatusImmune(state,p,kind,registry)||(registry&&passiveStatusImmune(state,p,kind,registry))))return p;if(p.volatile.some(x=>x.kind===kind)||(p.statusGrace?.[kind]??0)>0)return p;const next={...p,volatile:[...p.volatile,{kind,sourceId,appliedRound:round,remainingRounds:kind==='flinched'?1:3}]};return freeze(kind==='asleep'?stopConcentration(withoutWorkUp(next)):next);}

export function recover(p:PokemonCombatant,kind:NonvolatileStatus|import('../types').VolatileStatus,grace=1){return {...p,nonvolatile:p.nonvolatile?.kind===kind?undefined:p.nonvolatile,volatile:p.volatile.filter(x=>x.kind!==kind),statusGrace:{...p.statusGrace,[kind]:grace}};}
