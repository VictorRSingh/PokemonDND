import type { CustomSupportDefinition } from './custom-support-types';


export const stockpile: CustomSupportDefinition = {
 id: 'stockpile',
 rule: {range:0,target:'self',effect:'stockpile'},
 resolve({context:{s},next,caster,recipient}){
  let message='';
   const mods=recipient.modifiers??[],count=mods.filter(m=>m.kind==='stockpile').length;recipient={...recipient,modifiers:count>=3?mods:[...mods,{kind:'stockpile',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};message='Stockpile: '+Math.min(count+1,3)+' energy stacks and AC bonus';
  return {next,caster,recipient,message};
 }
};
