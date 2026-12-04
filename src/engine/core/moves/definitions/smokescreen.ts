import type {CustomSupportDefinition} from './custom-support-types';
import {createZone,type PersistentZone} from '../../persistent-zones';
import {smokeDirections,smokeContains,smokeSave,type SmokeDirection} from '../../smoke-wall';
import {stopConcentration,protectedBy} from '../../concentration';
import {getMoveStats} from '../../move-power';
import {effectiveScores} from '../../advanced-modifiers';
import {phaseState} from '../../phase-state';
export const smokescreen:CustomSupportDefinition={id:'smokescreen',rule:{range:30,target:'self',effect:'zone',pointRange:30,radius:0},resolve({context,next,caster}){
 const {s,input,actor,definition,species,registry,rng}=context;
 if(s.rules.battlefield!=='grid'||!input.areaPoint)throw Error('Smokescreen requires a battlefield point');
 const direction=(input.buffChoice??'east') as SmokeDirection;
 if(!smokeDirections.includes(direction))throw Error('Choose a valid Smokescreen direction');
 const dc=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'normal',input.movePower).saveDC;
 const expiresRound=s.turn!.round+10,id='smokescreen:'+actor.id+':'+(s.turnNumber??1);
 const zone:PersistentZone={id,kind:'smokescreen',ownerId:actor.id,point:input.areaPoint,radius:60,direction,expiresRound,createdTurn:s.turnNumber??1,concentration:true,triggered:[],saveDC:dc};
 caster=stopConcentration(caster);caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'smokescreen',expiresRound,expiresOnTurn:true}]};
 next={...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c)};
 next=createZone(next,zone);
 const messages:string[]=[];
 next={...next,combatants:[...next.combatants].map(c=>{
  if(c.kind!=='pokemon'||c.deployment!=='active'||c.currentHP<=0||!c.position||phaseState(c)||!smokeContains(zone,c.position))return c;
  const saved=smokeSave(next,c,dc,registry,rng);
  if(saved||protectedBy(c,'safeguard')){messages.push(c.name+' avoided blindness');return c;}
  const blinded={...c,modifiers:[...(c.modifiers??[]),{kind:'flash-blind' as const,moveId:'smokescreen',sourceId:actor.id,targetId:id,dc,expiresRound:Number.MAX_SAFE_INTEGER}]};
  messages.push(c.name+' blinded');if(c.id===caster.id)caster=blinded;return blinded;
 })};
 return {next,caster,recipient:caster,message:'Smokescreen created a 60-foot by 5-foot '+direction+' smoke wall'+(messages.length?'; '+messages.join('; '):'')};
}};
