import type { CustomSupportDefinition } from './custom-support-types';
import {getMoveStats} from '../../move-power';
import {effectiveScores} from '../../advanced-modifiers';

export const ingrain: CustomSupportDefinition = {
 id: 'ingrain',
 rule: {range:0,target:'self',effect:'ingrain'},
 resolve({context:{s,actor,definition,species,input},next,caster,recipient}){
  let message='';
   const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'typeless',input.movePower);recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='ingrain'),{kind:'ingrain',amount:3,dc:stats.modifier,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};message='Ingrain: rooted for three turns; healing at turn end';
  return {next,caster,recipient,message};
 }
};
