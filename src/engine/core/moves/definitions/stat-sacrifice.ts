import type {CustomSupportDefinition} from './custom-support-types';
import type {AbilityKey} from '../../../data/types';
import {effectiveScores,effectiveAttackScores,recordActivity} from '../../advanced-modifiers';
import {stopConcentration} from '../../concentration';
import {supportSave} from '../mechanics/support-save';
import {grantTimed,nextOwnRound} from '../mechanics/timed-effects';
import {applyDamage,concentrationDamage} from '../mechanics';
export const statSacrificeMoves:CustomSupportDefinition[]=[
 {id:'power-split',rule:{range:30,target:'other',effect:'timed-buff',offensive:true},resolve({context,next,caster,recipient}){
 const {s,input}=context,ability=input.buffChoice as AbilityKey; if(!['str','dex','wis'].includes(ability))throw Error('Choose STR, DEX or WIS for Power Split');
 const average=Math.floor((effectiveScores(caster)[ability]+effectiveScores(recipient)[ability])/2),save=supportSave(context,'cha','psychic');caster=stopConcentration(recordActivity(caster));
 if(!save.success)caster=grantTimed(caster,{kind:'power-split',ability,amount:average,expiresRound:s.turn!.round+10,expiresOnTurn:true});
 return {next,caster,recipient,save,message:save.success?'Power Split resisted':'Power Split: '+ability.toUpperCase()+' becomes '+average};}},
 {id:'power-swap',rule:{range:40,target:'other',effect:'timed-buff',offensive:true},resolve({context,next,caster,recipient}){
 const {s,input}=context,ability=input.buffChoice as AbilityKey;if(!['str','dex','con','int','wis','cha'].includes(ability))throw Error('Choose an ability for Power Swap');
 const a=effectiveAttackScores(caster)[ability],b=effectiveAttackScores(recipient)[ability],save=supportSave(context,'wis','psychic');
 if(!save.success){const expiresRound=nextOwnRound(s,recipient);const swapped=(p:typeof caster,amount:number)=>grantTimed({...p,modifiers:p.modifiers?.filter(m=>m.kind!=='power-swap')},{kind:'power-swap',ability,amount,sourceId:caster.id,targetId:recipient.id,expiresRound,expiresOnTurn:true,expiresAtEnd:true});caster=swapped(caster,b);recipient=swapped(recipient,a);}
 return {next,caster,recipient,save,message:save.success?'Power Swap resisted':'Swapped '+ability.toUpperCase()+' for attack and damage until the target finishes its next turn'};}},
 {id:'belly-drum',rule:{range:0,target:'self',effect:'timed-buff'},resolve({context,next,caster}){
 const {s,rng,registry}=context,amount=Math.floor(caster.maximumHP/2);caster=concentrationDamage(applyDamage(caster,amount,true,s),amount,rng,registry,s);
 caster=grantTimed(caster,{kind:'belly-drum',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true});caster=grantTimed(caster,{kind:'belly-drum-item-lock',expiresRound:Number.MAX_SAFE_INTEGER});
 return {next,caster,recipient:caster,message:'Belly Drum cost '+amount+' HP; +10 STR while deployed, healing items blocked for this encounter'};}},
 {id:'gravity',rule:{range:0,target:'self',effect:'concentration'},resolve({context,next,caster}){caster=grantTimed(stopConcentration(caster),{kind:'gravity',expiresRound:context.s.turn!.round+10,expiresOnTurn:true});return {next,caster,recipient:caster,message:'Gravity: moving 40-foot sphere for up to 10 rounds'};}}
];
