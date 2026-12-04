import type { CustomSupportDefinition } from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';

export const yawn: CustomSupportDefinition = {
 id: 'yawn',
 rule: {range:30,target:'other',effect:'delayed'},
 resolve({context:{s,actor,target},next,caster,recipient}){
  let message='';
   caster=recordActivity(caster);recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='yawn'),{kind:'yawn',sourceId:actor.id,amount:s.turn!.round+(s.initiative[s.turn!.slotIndex].combatantIds.includes(target.id)?1:0),expiresRound:Number.MAX_SAFE_INTEGER}]};message=recipient.name+' will fall asleep at the end of its next turn';
  return {next,caster,recipient,message};
 }
};
