import type {CustomSupportDefinition} from './custom-support-types';
import {stopConcentration} from '../../concentration';
import {recordActivity} from '../../advanced-modifiers';
import {grantTimed} from '../mechanics/timed-effects';

export const slackOff:CustomSupportDefinition={
 id:'slack-off',rule:{range:0,target:'self',effect:'delayed'},
 resolve({context,next,caster}){
  caster=grantTimed(stopConcentration(recordActivity(caster)),{kind:'slack-off',amount:2,appliedRound:context.s.turn!.round,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true});
  return {next,caster,recipient:caster,message:caster.name+' will recover after its next two turns'};
 }
};
