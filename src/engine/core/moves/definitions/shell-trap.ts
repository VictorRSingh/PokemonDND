import type {CustomSupportDefinition} from './custom-support-types';
export const shellTrap:CustomSupportDefinition={id:'shell-trap',rule:{range:0,target:'self'},resolve({context,next,caster}){
 if(caster.modifiers?.some(m=>m.kind==='shell-trap'))throw Error('A Shell Trap is already armed');
 caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'shell-trap',expiresRound:Number.MAX_SAFE_INTEGER}]};
 return {next,caster,recipient:caster,message:'Shell Trap armed; react when hit to detonate'};
}};
