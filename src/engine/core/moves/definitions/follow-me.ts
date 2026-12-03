import type {CustomSupportDefinition} from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';
import {grantTimed} from '../mechanics/timed-effects';
export const followMe:CustomSupportDefinition={id:'follow-me',rule:{range:0,target:'self',effect:'timed-buff'},resolve({context,next,caster}){
 caster=grantTimed(recordActivity(caster),{kind:'follow-me',expiresRound:context.s.turn!.round+1,expiresOnTurn:true});
 return {next,caster,recipient:caster,message:'Follow Me draws nearby enemy attacks'};
}};
