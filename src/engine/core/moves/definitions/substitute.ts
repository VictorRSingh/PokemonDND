import type {CustomSupportDefinition} from './custom-support-types';
import {stopConcentration} from '../../concentration';
import {diceOwner} from '../../random';
import {statusFace} from '../mechanics';
export const substitute:CustomSupportDefinition={id:'substitute',rule:{range:0,target:'self',effect:'concentration'},resolve({context,next,caster}){
 const {s,rng,input}=context;
 const repeat=caster.substituteAttempted;
 caster={...caster,substituteAttempted:true};
 if(repeat&&diceOwner(caster.name,'Substitute repeat use d20',()=>statusFace(s,rng,20,input.manualAbility))<=15)return {next,caster,recipient:caster,message:'Substitute repeat attempt failed'};
 const hp=Math.floor(caster.currentHP/4);
 if(hp<1)return {next,caster,recipient:caster,message:'Substitute failed: insufficient HP to create a duplicate'};
 caster=stopConcentration(caster);
 caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'substitute',amount:hp,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
 return {next,caster,recipient:caster,message:caster.name+' created a Substitute with '+hp+' HP and AC 1'};
}};
