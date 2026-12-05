import type {CustomSupportDefinition} from './custom-support-types';
import {mimicChoice} from '../../mimic';
import {stopConcentration} from '../../concentration';
export const mimic:CustomSupportDefinition={id:'mimic',rule:{range:120,target:'other',effect:'concentration'},resolve({context,next,caster,recipient}){
 const copiedMoveId=mimicChoice(caster,recipient,context.input.buffChoice);
 const index=caster.pokemon.learnedMoves.findIndex(m=>m.moveId==='mimic');
 if(index<0)throw Error('Mimic move slot not found');
 caster=stopConcentration(caster);
 caster={...caster,mimicSlot:{index,copiedMoveId},pokemon:{...caster.pokemon,learnedMoves:caster.pokemon.learnedMoves.map((m,i)=>i===index?{...m,moveId:copiedMoveId}:m)},modifiers:[...(caster.modifiers??[]),{kind:'mimic',expiresRound:context.s.turn!.round+10,expiresOnTurn:true}]};
 return {next,caster,recipient,message:caster.name+' temporarily replaced Mimic with '+(context.registry.getMove(copiedMoveId)?.name??copiedMoveId)};
}};
