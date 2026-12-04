import type {CustomSupportDefinition} from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';
import {stopConcentration} from '../../concentration';

export function sacrificeWish(id:'healing-wish'|'lunar-dance'):CustomSupportDefinition{return {id,rule:{range:0,target:'self',effect:'concentration'},resolve({context,next,caster}){
 const lost=caster.currentHP;
 caster=stopConcentration(recordActivity(caster));
 caster={...caster,currentHP:0,temporaryHP:0,modifiers:[...(caster.modifiers??[]),{kind:id,sourceId:caster.id,amount:id==='healing-wish'?lost:undefined,expiresRound:Number.MAX_SAFE_INTEGER}]};
 return {next,caster,recipient:caster,message:caster.name+' fainted to prepare '+(id==='healing-wish'?'Healing Wish':'Lunar Dance')};
}}}
