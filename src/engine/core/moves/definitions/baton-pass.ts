import type {CustomSupportDefinition} from './custom-support-types';
export const batonPass:CustomSupportDefinition={id:'baton-pass',rule:{range:0,target:'self'},resolve({next,caster}){
 caster={...caster,moveSwitchRequest:{targetId:caster.id,kind:'baton'}};
 return {next,caster,recipient:caster,message:caster.name+' attempts to Baton Pass'};
}};
