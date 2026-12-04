import type { PokemonCombatant } from '../../types';
import { concentration, stopConcentration } from '../../concentration';
import {isPhaseMove,clearPhase} from '../../phase-state';

export function chargedMove(p:PokemonCombatant,moveId:string){
 return p.modifiers?.find(m=>(m.kind==='move-charge'||m.kind==='bide'||m.kind==='phase-charge'||m.kind==='vital-throw')&&m.moveId===moveId);
}

export function chargedMoveReady(p:PokemonCombatant,moveId:string){
 return chargedMove(p,moveId)?.amount===1;
}

export function beginChargedMove(p:PokemonCombatant,moveId:string,round:number,acBonus=0,targetId?:string){
 if(moveId==='bide')return {...p,modifiers:[...(p.modifiers??[]).filter(m=>m.kind!=='bide'),{kind:'bide' as const,moveId,amount:0,appliedRound:round,expiresRound:round+(p.level>=10?3:2)}]};
 if(moveId==='vital-throw')return {...p,modifiers:[...(p.modifiers??[]).filter(m=>m.kind!=='vital-throw'),{kind:'vital-throw' as const,moveId,amount:0,expiresRound:round+1,expiresOnTurn:true,expiresAtEnd:true,...(targetId?{targetId}:{})}]};
 if(isPhaseMove(moveId))return {...clearPhase(p),modifiers:[...(clearPhase(p).modifiers??[]),{kind:'phase-charge' as const,moveId,amount:0,expiresRound:round+1,expiresOnTurn:true,expiresAtEnd:true}]};
 const focused=stopConcentration(p);
 if(moveId==='future-sight'||moveId==='swords-dance')return {...focused,modifiers:[...(focused.modifiers??[]),{kind:'move-charge' as const,moveId,amount:moveId==='future-sight'?1:0,damageBonus:moveId==='swords-dance'?1:0,expiresRound:round+(moveId==='future-sight'?3:10),expiresOnTurn:true,expiresAtEnd:true}]};
 return {...focused,modifiers:[...(focused.modifiers??[]),{kind:'move-charge' as const,moveId,amount:0,damageBonus:acBonus,expiresRound:round+1,expiresOnTurn:true,expiresAtEnd:true}]};
}

export function advanceBide(p:PokemonCombatant,round:number):PokemonCombatant{
 const effect=chargedMove(p,'bide');
 if(effect?.kind!=='bide'||effect.amount!==0||round<=(effect.appliedRound??round))return p;
 return {...p,modifiers:p.modifiers!.map(m=>m===effect?{...m,amount:1}:m)};
}

export function finishBideTurn(p:PokemonCombatant,round:number,canHold:boolean):PokemonCombatant{
 const effect=chargedMove(p,'bide');
 if(effect?.kind!=='bide'||effect.amount!==1)return p;
 if(canHold&&p.level>=10&&round===(effect.appliedRound??round)+1){
  return {...p,modifiers:p.modifiers!.map(m=>m===effect?{...m,amount:0}:m)};
 }
 return finishChargedMove(p,'bide');
}

export function finishChargedMove(p:PokemonCombatant,moveId:string){
 const effect=chargedMove(p,moveId);if(!effect)return p;
 const cleared={...p,modifiers:p.modifiers?.filter(m=>m!==effect)};
 return effect.kind==='bide'||effect.kind==='phase-charge'||effect.kind==='vital-throw'?cleared:stopConcentration(cleared);
}

export function hasChargedConcentration(p:PokemonCombatant){return concentration(p)?.kind==='move-charge';}
