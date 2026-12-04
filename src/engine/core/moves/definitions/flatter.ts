import type {CustomSupportDefinition} from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';
import {inflictStatus} from '../mechanics';
export const flatter:CustomSupportDefinition={id:'flatter',rule:{range:30,target:'other',effect:'timed-buff',offensive:true},resolve({context,next,caster,recipient}){
 const {s,registry}=context;caster=recordActivity(caster);
 const updated=inflictStatus(recipient,'confused',caster.id,s,registry);
 if(updated!==recipient)recipient={...updated,volatile:updated.volatile.map(m=>m.kind==='confused'?{...m,doubleAttackProficiency:true}:m)};
 return {next,caster,recipient,message:updated===context.target?'Flatter did not induce confusion':'Flatter confused the target'};
}};