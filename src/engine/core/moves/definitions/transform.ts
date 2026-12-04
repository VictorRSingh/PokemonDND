import type {CustomSupportDefinition} from './custom-support-types';
import {stopConcentration} from '../../concentration';
import {restoreMimic} from '../../mimic';
import {controlRating,restoreTransform} from '../../transform';
import {effectivePokemonTypes} from '../../effective-types';
import {effectiveAbilityId} from '../../effective-abilities';
export const transform:CustomSupportDefinition={id:'transform',rule:{range:50,target:'other',effect:'concentration'},resolve({context,next,caster,recipient}){
 const targetSpecies=context.registry.getSpecies(recipient.pokemon.speciesId);
 if(!targetSpecies)throw Error('Unknown Transform target species');
 const trainer=context.s.combatants.find(p=>p.kind==='trainer'&&p.id===caster.trainerId);
 const level=caster.trainerControlLevel??trainer?.level;
 const owned=!!caster.trainerId||!!(caster as {teamId?:string}).teamId;
 if(owned&&(level===undefined||targetSpecies.speciesRating>controlRating(level)))return {next,caster,recipient,message:'Transform failed: target exceeds the trainer control rating or trainer level is unavailable'};
 caster=restoreTransform(restoreMimic(stopConcentration(caster)));
 const original={speciesId:caster.pokemon.speciesId,abilityScores:caster.abilityScores,pokemonAbilityScores:caster.pokemon.abilityScores,speed:caster.speed,abilityId:caster.pokemon.abilityId,learnedMoves:caster.pokemon.learnedMoves,burnedUp:caster.burnedUp};
 const types=effectivePokemonTypes(recipient,targetSpecies.types),abilityId=effectiveAbilityId(recipient);
 caster={...caster,transformOriginal:original,abilityScores:{...recipient.abilityScores},speed:{...recipient.speed},burnedUp:false,pokemon:{...caster.pokemon,speciesId:targetSpecies.id,abilityScores:{...recipient.abilityScores},abilityId,learnedMoves:recipient.pokemon.learnedMoves.map(m=>({...m,pp:{...m.pp}}))},modifiers:[...(caster.modifiers??[]),{kind:'transform',types,abilityId,expiresRound:context.s.turn!.round+10,expiresOnTurn:true}]};
 return {next,caster,recipient,message:caster.name+' transformed into '+recipient.name+' for up to one minute'};
}};
