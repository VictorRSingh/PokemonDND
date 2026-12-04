import type {CustomSupportDefinition} from './custom-support-types';
import {relocationPoint} from '../../move-relocation';
export const relocationMoves:readonly CustomSupportDefinition[]=['splash','teleport'].map(id=>({id,rule:{range:id==='teleport'?40:0,target:'self'},resolve({context,next,caster}){
 const {s,input,actor}=context;
 const destination=relocationPoint(s,actor,id,input.areaPoint,input.buffChoice);
 if(!destination){
  caster={...caster,wildEscapeCredit:true};
  return {next,caster,recipient:caster,message:'Teleport contributed one automatic success toward a wild battle escape; group escape resolution is not automated'};
 }
 caster={...caster,position:destination,modifiers:[...(caster.modifiers??[]).filter(m=>m.kind!=='move-jump'),...(destination.elevation>0&&(id==='splash'||!(caster.speed.flying??0))?[{kind:'move-jump' as const,expiresRound:s.turn!.round,expiresOnTurn:true,expiresAtEnd:true}]:[])]};
 return {next,caster,recipient:caster,message:id==='splash'?caster.name+' jumped '+(destination.elevation-actor.position!.elevation)+' feet without damage':caster.name+' teleported to '+destination.x+', '+destination.y+', '+destination.elevation};
}}));
