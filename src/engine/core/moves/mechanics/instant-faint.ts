import type {CustomSupportDefinition} from '../definitions/custom-support-types';
import {recordActivity,withoutWorkUp} from '../../advanced-modifiers';
import {recordManualD20,rollD20} from '../../d20';
import {diceOwner} from '../../random';
import {stopConcentration} from '../../concentration';
import {isRaised} from '../../grounding';
import {boardPosition} from '../../v2/placement';

/** The handbook calls for an unmodified d20, not an attack or damage roll. */
export function instantFaint(id:string,range:number):CustomSupportDefinition{
 return {id,rule:{range,target:'enemy',effect:'instant-faint',offensive:true},
 resolve({context:{actor,target,s,input,rng,definition,registry},next,caster,recipient}){
  caster=recordActivity(caster);
  if(target.level-actor.level>=10)return {next,caster,recipient,message:definition.name+' automatically failed: level difference'};
  const roll=s.rules.rollMode==='manual'?recordManualD20(0,input.manualAttack??[]):diceOwner(actor.name,definition.name+' d20',()=>rollD20(0,rng,{},'digital'));
  const airborne=(target.speed.flying??0)>0||isRaised(s,target,registry);
  const succeeds=roll.natural===20&&(id!=='fissure'||!airborne);
  if(succeeds)recipient=withoutWorkUp(recordActivity(stopConcentration({...recipient,currentHP:0,temporaryHP:0})));
  if(id==='fissure'&&succeeds&&target.position&&s.rules.battlefield==='grid'){
   const terrain={...(next.battlefieldTerrain??{})};
   for(let x=target.position.x-20;x<=target.position.x+20;x+=5)for(let y:number=target.position.y-20;y<=target.position.y+20;y+=5){
    const point={x,y,elevation:0};if(!boardPosition(point)||Math.max(Math.abs(x-target.position.x),Math.abs(y-target.position.y))>20)continue;
    const key=x+','+y;if(terrain[key]!=='wall'&&terrain[key]!=='blocked')terrain[key]='difficult';
   }
   next={...next,battlefieldTerrain:terrain};
  }
  return {next,caster,recipient,message:definition.name+' rolled '+roll.natural+(succeeds?': target fainted':': no effect')};
 }};
}
