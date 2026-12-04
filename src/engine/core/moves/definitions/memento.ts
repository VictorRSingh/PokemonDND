import type {CustomSupportDefinition} from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';
import {stopConcentration} from '../../concentration';
import {nextOwnRound} from '../mechanics/timed-effects';

export const memento:CustomSupportDefinition={id:'memento',rule:{range:5,target:'enemy',effect:'instant-faint',offensive:true},resolve({context,next,caster,recipient}){
 const {s,actor}=context;
 caster=stopConcentration(recordActivity(caster));
 const expiresRound=nextOwnRound(s,recipient)+1;
 caster={...caster,currentHP:0,temporaryHP:0};
 recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='memento'||m.sourceId!==actor.id),{kind:'memento',sourceId:actor.id,moveId:'memento',appliedRound:s.turn!.round,expiresRound,expiresOnTurn:true,expiresAtEnd:true}]};
 next={...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c.id===recipient.id?recipient:c)};
 return {next,caster,recipient,message:actor.name+' fainted; '+recipient.name+' is incapacitated by Memento'};
}};
