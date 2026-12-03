import type { CustomSupportDefinition } from './custom-support-types';
import {stopConcentration} from '../../concentration';
import {recordActivity} from '../../advanced-modifiers';
import {resetArmorChanges} from '../../defensive-effects';

export const odorSleuth: CustomSupportDefinition = {
 id: 'odor-sleuth',
 rule: {range:30,target:'other',effect:'odor-sleuth'},
 resolve({context:{s},next,caster,recipient}){
  let message='';
   caster=stopConcentration(recordActivity(caster));
   recipient=resetArmorChanges(recipient,true);
   caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'odor-sleuth',targetId:recipient.id,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
   message='Odor Sleuth: '+recipient.name+' cannot activate AC-boosting moves; nearby type immunities overridden';
  return {next,caster,recipient,message};
 }
};
