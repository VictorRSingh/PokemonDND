import type {CustomSupportDefinition} from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';
import {grantTimed} from '../mechanics/timed-effects';
export const matBlock:CustomSupportDefinition={id:'mat-block',rule:{range:0,target:'self',effect:'timed-buff'},resolve({context,next,caster}){
 caster=grantTimed(recordActivity(caster),{kind:'mat-block',expiresRound:context.s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true});
 return {next,caster,recipient:caster,message:'Mat Block protects nearby allies from move damage through the next turn'};
}};
