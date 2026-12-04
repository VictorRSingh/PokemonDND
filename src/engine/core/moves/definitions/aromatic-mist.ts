import type { CustomSupportDefinition } from './custom-support-types';
import type { Combatant } from '../../types';
import { recordActivity } from '../../advanced-modifiers';
import { withinField } from '../../concentration';

export const aromaticMist: CustomSupportDefinition = {
 id: 'aromatic-mist',
 rule: {range:0,target:'self',effect:'aromatic-mist'},
 resolve({context:{s,actor},next,caster}){
  const sides=actor.level>=10?6:4;
  const eligible=s.combatants.filter(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId===actor.sideId&&withinField(s,actor,c,5));
  const grant=<T extends Combatant>(p:T):T=>({...p,modifiers:[...(p.modifiers??[]).filter(m=>m.kind!=='aromatic-mist'||m.sourceId!==actor.id),{kind:'aromatic-mist',sourceId:actor.id,amount:sides,expiresRound:s.turn!.round+10,expiresOnTurn:true}]});
  caster=grant(recordActivity(caster));const recipient=caster;
  const ids=new Set(eligible.map(c=>c.id));next={...next,combatants:next.combatants.map(c=>ids.has(c.id)?grant(c):c)};
  return {next,caster,recipient,message:'Aromatic Mist grants '+eligible.map(c=>c.name).join(', ')+' a d'+sides+' bonus on saves'};
 }
};
