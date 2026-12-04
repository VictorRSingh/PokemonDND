import type { CustomSupportDefinition } from './custom-support-types';


export const foresight: CustomSupportDefinition = {
 id: 'foresight',
 rule: {range:0,target:'self',effect:'foresight'},
 resolve({context:{s},next,caster,recipient}){
  let message='';
   recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='foresight'),{kind:'foresight',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};
   message='Foresight is ready for the next Normal, Fighting, or Ghost move';
  return {next,caster,recipient,message};
 }
};
