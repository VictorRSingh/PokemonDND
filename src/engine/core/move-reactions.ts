import {compiledReactionMoves} from './compiled-reaction-moves';
import {concentrating,withinField,concentrationAdvantage,concentrationRollDice,odorBlocksMove,ragePowderSources} from './concentration';
import {effectiveScores,saveBoost} from './advanced-modifiers';
import {getAbilityModifier} from './ability-scores';
import {getProficiencyBonus} from './progression';
import {getMoveStats} from './move-power';
import {rollD20} from './d20';
import type {GameDataRegistry} from '../data/registry';
import {kingsShieldActive} from './defensive-effects';
import {spendReaction} from './encounter';
import {diceInputPrefix,diceOwner,type RandomSource} from './random';
import {resolveAttack,resolveDamage,typeMultiplier} from './resolution';
import {moveEffectiveness} from './immunity-effects';
import {statusRestrictions,statusDisadvantages} from './status-rules';
import {inflictStatus} from './moves/mechanics';
import {applyDamage} from './moves/mechanics';
import {effectiveAC} from './defensive-effects';
import {parseDiceExpression} from './dice';
import {effectivePokemonTypes} from './effective-types';
import type {EncounterState,PokemonCombatant} from './types';
import {nextOwnRound} from './moves/mechanics/timed-effects';
import {soundMoveBlocked} from './sound-moves';
import {phaseState} from './phase-state';
import {resolveDirectMove} from './moves/resolve-direct';
import {tacticalCover} from './targeting';

type ReactionMoveId=keyof typeof compiledReactionMoves;
type ReactionRule=(typeof compiledReactionMoves)[ReactionMoveId];
type RepeatDefenseMove=NonNullable<PokemonCombatant['attemptedDefensiveReactions']>[number];
const repeatDefenseNames={protect:'Protect',detect:'Detect',endure:'Endure','baneful-bunker':'Baneful Bunker','spiky-shield':'Spiky Shield','kings-shield':"King's Shield"} as const;
export function isRepeatDefenseMove(id:string):id is RepeatDefenseMove{
 return Object.prototype.hasOwnProperty.call(repeatDefenseNames,id);
}
type RetaliatoryShield='baneful-bunker'|'spiky-shield';
type AttackKind='melee'|'ranged';
export type MoveReactionChoice={key:string;actorId:string;moveId?:string};
export type MoveReactionOffer={key:string;actorId:string;moveIds:readonly ReactionMoveId[];incomingDamage?:number;incomingMove?:string};
export type SelectMoveReaction=(offer:MoveReactionOffer)=>string|undefined;

export class PendingMoveReaction extends Error {
 readonly faces=diceInputPrefix();
 constructor(readonly offer:MoveReactionOffer){
  super('Move reaction choice required');
 }
}

export const reactionMoveIds=Object.keys(compiledReactionMoves) as ReactionMoveId[];

export function openingGuardWindow(state:Pick<EncounterState,'turn'|'turnNumber'>){
 return state.turn?.round===1&&(state.turnNumber??(state.turn.slotIndex===0?1:2))===1;
}
/** V2 normally withholds reactions until the first own turn. Quick Guard alone is available on the opening turn. */
export function earlyQuickGuard(state:Pick<EncounterState,'turn'|'turnNumber'|'initiative'|'reactionAvailable'>&{rules:{reactions:boolean}},actor:PokemonCombatant){
 return 'modelVersion' in state&&state.modelVersion===2&&state.rules.reactions&&openingGuardWindow(state)&&
 !state.reactionAvailable[actor.id]&&!actor.openingGuardUsed&&!state.initiative[state.turn!.slotIndex]?.combatantIds.includes(actor.id);
}

export function beforeAttackRoll(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,rolled:boolean,damaging:boolean,melee:boolean,rng:RandomSource,registry:GameDataRegistry,declaredMelee=melee){
 const opening=openingGuardWindow(state);
 const result=resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='before-attack-roll'&&(rule.effect==='preemptive-attack'?declaredMelee&&withinField(state,target,attacker,['huge','gargantuan'].includes(registry.getSpecies(target.pokemon.speciesId)?.size??'')?10:5):rule.effect==='status-reaction'?melee:rule.effect==='opening-guard'?damaging&&opening&&strike===0:
   rule.effect==='persistent-shield'?damaging&&!kingsShieldActive(target):rule.effect==='poison-shield'?damaging:rolled&&(rule.target==='self'||strike===0)));
 let next=result.state;
 const messages:string[]=[];
 if(result.effects.includes('kings-shield')){
  const attempt=repeatDefense(next,target,'kings-shield',rng);
  next=attempt.state;
  if(attempt.success)next={...next,combatants:next.combatants.map(p=>p.id===target.id?{...p,modifiers:[...(p.modifiers??[]),{kind:'kings-shield',expiresRound:state.turn!.round,expiresOnTurn:true}]}:p)};
  messages.push(target.name+(attempt.success?' used ':' failed to use ')+repeatDefenseNames['kings-shield']+attempt.detail);
 }
 const guarded=result.effects.includes('quick-guard');
 if(guarded)messages.push('Quick Guard protects '+target.name+' from this attack');
 if(result.effects.includes('sucker-punch')){
  const reactor=next.combatants.find((p):p is PokemonCombatant=>p.id===target.id&&p.kind==='pokemon');
  const victim=next.combatants.find((p):p is PokemonCombatant=>p.id===attacker.id&&p.kind==='pokemon');
  const definition=registry.getMove('sucker-punch'),species=reactor&&registry.getSpecies(reactor.pokemon.speciesId),defender=victim&&registry.getSpecies(victim.pokemon.speciesId);
  if(!reactor||!victim||!definition||!species||!defender)throw Error('Invalid Sucker Punch combatants');
  const rule=compiledReactionMoves['sucker-punch'];
  const cover=reactor.position&&victim.position?tacticalCover(next,reactor.position,victim.position):'none';
  if(cover!=='full'){
   const reactionState=next.rules.rollMode==='manual'?{...next,rules:{...next.rules,rollMode:'digital' as const}}:next;
   const strikeResult=resolveDirectMove({s:reactionState,next:reactionState,v:next.version,registry,input:{actorId:reactor.id,targetId:victim.id,moveId:'sucker-punch',reaction:true},actor:reactor,acting:reactor,target:victim,definition,species,defender,rng,penaltySources:[],useForesight:false,completeOnOutcome:false,reactionAlreadyPaid:true,handler:{range:5,dice:rule.dice,type:rule.type},struggle:false,continuation:false,bonusContinuation:false,cover,attackPosition:reactor.position,quickPath:[],meleeReach:['huge','gargantuan'].includes(species.size)?10:5});
   next={...strikeResult.state,rules:next.rules};messages.push(reactor.name+' used Sucker Punch for '+strikeResult.amount+' damage'+(strikeResult.attack?.hit?'':' (miss)'));
  }
 }
 const spore=result.effects.find(id=>id==='spore'||id==='stun-spore');
 if(spore){
  const rule=compiledReactionMoves[spore];
  if(rule.effect!=='status-reaction')throw Error('Invalid spore reaction rule');
  const source=registry.getSpecies(target.pokemon.speciesId),definition=registry.getMove(spore),attackerSpecies=registry.getSpecies(attacker.pokemon.speciesId);
  if(!source||!definition||!attackerSpecies)throw Error('Unknown spore reaction species or move');
  const stats=getMoveStats(target.level,effectiveScores(target),definition.movePower,source.types,'grass');
  const ability=rule.ability;
  const bonus=getAbilityModifier(effectiveScores(attacker)[ability])+(attackerSpecies.savingThrows.includes(ability)?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const save=diceOwner(attacker.name,source.name+' '+ability.toUpperCase()+' save vs DC '+stats.saveDC,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:statusDisadvantages(attacker,'save',ability),bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  if(save.total<stats.saveDC){
   next={...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id&&p.kind==='pokemon'?inflictStatus(p,rule.status,target.id,state,registry):p)};
  }
  messages.push(source.name+' used '+definition.name+'; '+attacker.name+' '+ability.toUpperCase()+' save '+save.total+' vs DC '+stats.saveDC+(save.total<stats.saveDC?' failed':' succeeded'));
 }
 const retaliation=resolveRetaliatoryShield(next,target,'baneful-bunker',result.effects.includes('baneful-bunker'),rng);
 if(retaliation.message)messages.push(retaliation.message);
 return {...retaliation,guarded,message:messages.length?messages.join(' | '):undefined,
  effects:result.effects.filter(id=>id!=='baneful-bunker'&&id!=='kings-shield'&&id!=='quick-guard'&&id!=='sucker-punch')};
}

export function afterAttackRoll(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,attack:ReturnType<typeof resolveAttack>,moveName:string,damagingMelee:boolean,rng:RandomSource,moveId:string,registry:GameDataRegistry,guaranteedHit=false){
 const rule=compiledReactionMoves.withdraw;
 const raisedAC=attack.ac+(target.level>=rule.tierLevel?rule.tierBonus:rule.bonus);
 const wouldMiss=!guaranteedHit&&attack.roll.rolls.length>0&&attack.roll.natural!==20&&attack.roll.total<raisedAC;
 const result=resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='after-attack-roll'&&(rule.effect==='normal-hit'?attack.critical:rule.effect==='counterattack'?attack.hit&&damagingMelee:rule.effect==='grass-shield'?damagingMelee:rule.effect==='drain-pp'?state.rules.trackPP&&attacker.pokemon.learnedMoves.some(m=>m.moveId===moveId&&m.pp.kind==='limited'&&m.pp.remaining>0)&&withinField(state,target,attacker,rule.range):rule.effect==='restrict-next-move'?withinField(state,target,attacker,rule.range):wouldMiss&&!odorBlocksMove(state,target,'withdraw')),
  {incomingMove:moveName},'attack-result');
 const chosen=result.effects[0];
 if(chosen==='spite'||chosen==='torment'){
  const source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!victim||!definition)throw Error('Unknown reaction species or move');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,source.types,chosen==='spite'?'ghost':'dark').saveDC;
  const bonus=getAbilityModifier(effectiveScores(attacker).wis)+(victim.savingThrows.includes('wis')?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const label=definition.name;
  const save=diceOwner(attacker.name,label+' WIS save vs DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:[...statusDisadvantages(attacker,'save','wis'),...(concentrating(target,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  let updated=attacker, detail=' resisted';
  if(save.total<dc){
   if(chosen==='spite'){
    const sides=compiledReactionMoves.spite.sides[target.level>=17?3:target.level>=10?2:target.level>=5?1:0];
    const drain=diceOwner(target.name,'Spite PP drain d'+sides,()=>rng.nextInt(1,sides));
    const learned=attacker.pokemon.learnedMoves.find(m=>m.moveId===moveId);
    const actual=learned?.pp.kind==='limited'?Math.min(drain,learned.pp.remaining):0;
    updated={...attacker,pokemon:{...attacker.pokemon,learnedMoves:attacker.pokemon.learnedMoves.map(m=>m.moveId===moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:Math.max(0,m.pp.remaining-drain)}}:m)}};
    detail=' lost '+actual+' additional PP';
   }else{
    const turn=state.turn!;
    const index=state.initiative.findIndex(slot=>slot.combatantIds.includes(attacker.id));
    const expiresRound=turn.round+(index>turn.slotIndex?0:1);
    updated={...attacker,modifiers:[...(attacker.modifiers??[]).filter(m=>m.kind!=='torment'||m.moveId!==moveId),{kind:'torment',moveId,expiresRound,expiresOnTurn:true,expiresAtEnd:true}]};
    detail=' cannot use '+moveName+' on its next turn';
   }
  }
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?updated:p)},attack,shield:undefined,message:label+': '+attacker.name+' WIS '+save.total+' vs DC '+dc+detail};
 }
 if(chosen==='counter'||chosen==='struggle-bug'){
  const counterRule=compiledReactionMoves[chosen];
  if(counterRule.effect!=='counterattack')throw Error('Invalid counterattack reaction rule');
  const source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!victim||!definition)throw Error('Unknown counterattack species or move');
  const stats=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),counterRule.type);
  const roll=diceOwner(target.name,definition.name+' reaction attack',()=>rollD20(stats.attackBonus,rng,{},'digital'));
  const retaliation=resolveAttack(roll,effectiveAC(attacker,state));
  if(!retaliation.hit)return {state:result.state,attack,message:definition.name+' reaction attack missed'};
  const dice=counterRule.dice[target.level>=17?3:target.level>=10?2:target.level>=5?1:0];
  const damage=diceOwner(target.name,definition.name+' damage',()=>resolveDamage(parseDiceExpression(dice),stats.damageBonus,typeMultiplier(counterRule.type,victim),retaliation.critical,rng,{digital:true}));
  const updated=applyDamage(attacker,damage.amount,false,state,target.id);
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?updated:p)},attack,message:definition.name+' reaction attack hit for '+damage.amount+' damage'};
 }
 if(chosen==='lucky-chant')return {state:result.state,attack:{...attack,critical:false},shield:undefined,message:target.name+' used Lucky Chant to prevent the critical hit'};
 if(chosen==='withdraw')return {state:result.state,attack:{...attack,ac:raisedAC,hit:false,critical:false},shield:undefined,message:target.name+' used Withdraw to turn the hit into a miss'};
 return {...resolveRetaliatoryShield(result.state,target,'spiky-shield',chosen==='spiky-shield',rng),attack};
}

function resolveRetaliatoryShield(state:EncounterState,target:PokemonCombatant,moveId:RetaliatoryShield,selected:boolean,rng:RandomSource):
 {state:EncounterState;shield?:RetaliatoryShield;message?:string}{
 if(!selected)return {state};
 const attempt=repeatDefense(state,target,moveId,rng);
 return {state:attempt.state,...(attempt.success?{shield:moveId}:{}),
  message:target.name+(attempt.success?' used ':' failed to use ')+repeatDefenseNames[moveId]+attempt.detail};
}

export function beforeAttackDamage(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,attack:AttackKind,amount:number,rng:RandomSource,registry:GameDataRegistry,ignoreDamageReduction=false,rerollDamage?:()=>number,incomingMoveId?:string,areaDamage=false):{state:EncounterState;amount:number;message?:string}{
 const lethalThreshold=target.currentHP+target.temporaryHP;
 const result=resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='before-attack-damage'&&(!areaDamage||rule.effect==='deplete-attacking-move-pp')&&(rule.effect==='endure'?amount>=lethalThreshold:rule.effect==='damage-retaliation'?amount>0&&attack==='melee':rule.effect==='damage-reroll'?amount>0&&!!rerollDamage:rule.effect==='deplete-attacking-move-pp'?amount>=lethalThreshold&&!!incomingMoveId&&attacker.pokemon.learnedMoves.some(m=>m.moveId===incomingMoveId&&m.pp.kind==='limited'&&m.pp.remaining>0):rule.attack===attack),
  {incomingDamage:amount});
 const chosen=result.effects[0];
 if(chosen==='attract'){
  const rule=compiledReactionMoves[chosen],source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(rule.effect!=='damage-reroll'||!source||!victim||!definition||!rerollDamage)throw Error('Invalid Attract damage reaction');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),'normal').saveDC;
  const bonus=getAbilityModifier(effectiveScores(attacker).cha)+(victim.savingThrows.includes('cha')?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const save=diceOwner(attacker.name,'CHA saving throw vs Attract DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:statusDisadvantages(attacker,'save','cha'),bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  if(save.total<dc){const reroll=rerollDamage(),lower=Math.min(amount,reroll);return {state:result.state,amount:lower,message:'Attract: '+attacker.name+' CHA '+save.total+' vs DC '+dc+' failed; damage '+amount+' rerolled to '+reroll+', using '+lower};}
  return {state:result.state,amount,message:'Attract: '+attacker.name+' CHA '+save.total+' vs DC '+dc+' succeeded'};
 }
 if(chosen==='grudge'){
  const rule=compiledReactionMoves[chosen],source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(rule.effect!=='deplete-attacking-move-pp'||!source||!victim||!definition||!incomingMoveId)throw Error('Invalid Grudge reaction');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),'ghost').saveDC;
  const bonus=getAbilityModifier(effectiveScores(attacker).wis)+(victim.savingThrows.includes('wis')?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const save=diceOwner(attacker.name,'WIS saving throw vs Grudge DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:statusDisadvantages(attacker,'save','wis'),bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  const updated=save.total<dc?{...attacker,pokemon:{...attacker.pokemon,learnedMoves:attacker.pokemon.learnedMoves.map(m=>m.moveId===incomingMoveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:0}}:m)}}:attacker;
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?updated:p)},amount,message:'Grudge: '+attacker.name+' WIS '+save.total+' vs DC '+dc+(save.total<dc?' failed; '+registry.getMove(incomingMoveId)?.name+' PP depleted':' succeeded')};
 }
 if(chosen==='metal-burst'){
  const rule=compiledReactionMoves[chosen];
  if(rule.effect!=='damage-retaliation')throw Error('Invalid damage retaliation rule');
  const source=registry.getSpecies(target.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!definition)throw Error('Unknown Metal Burst species or move');
  const stats=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),'steel');
  const roll=diceOwner(target.name,'Metal Burst reaction attack',()=>rollD20(stats.attackBonus,rng,{disadvantage:['Metal Burst']},'digital'));
  const retaliation=resolveAttack(roll,effectiveAC(attacker,state));
  if(!retaliation.hit)return {state:result.state,amount,message:'Metal Burst reaction attack missed'};
  const multiplier=moveEffectiveness(result.state,target,attacker,'steel',source,registry);
  const returned=Math.floor(Math.min(amount,rule.maximumLevelMultiplier*target.level)*multiplier);
  const updated=applyDamage(attacker,returned,false,result.state,target.id);
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?updated:p)},amount,message:'Metal Burst returned '+returned+' Steel damage'};
 }
 if(chosen==='endure'){
  const attempt=repeatDefense(result.state,target,chosen,rng);
  return {state:attempt.state,amount:attempt.success?lethalThreshold-1:amount,
   message:target.name+(attempt.success?' endured with 1 HP':' failed to endure')+attempt.detail};
 }
 if(chosen==='reflect'||chosen==='light-screen'){
  if(ignoreDamageReduction)return {state:result.state,amount,message:target.name+' '+(chosen==='reflect'?'Reflect':'Light Screen')+' was bypassed'};
  const reduced=Math.floor(amount/2);
  return {state:result.state,amount:reduced,message:target.name+' '+(chosen==='reflect'?'Reflect':'Light Screen')+': '+amount+' damage reduced to '+reduced};
 }
 return {state:result.state,amount};
}

export function beforeMoveEffect(state:EncounterState,source:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,moveName:string,rng:RandomSource,scope='target',forceAvoidanceFailure=false,encoreContext?:{registry:GameDataRegistry;moveId:string}):{state:EncounterState;avoided:boolean;encored?:PokemonCombatant}{
 const result=resolveMoveReactions(state,source,target,select,0,rule=>rule.stage==='before-move-effect'&&(!['Phantom Force','Shadow Force','Hyperspace Hole'].includes(moveName)||rule.effect!=='avoid')&&(rule.effect!=='encore-lock'||!!encoreContext&&source.id!==target.id),{incomingMove:moveName},scope);
 const chosen=result.effects[0];
 if(chosen==='encore'&&encoreContext){
  const {registry,moveId}=encoreContext,definition=registry.getMove('encore'),ownerSpecies=registry.getSpecies(target.pokemon.speciesId),sourceSpecies=registry.getSpecies(source.pokemon.speciesId);
  if(!definition||!ownerSpecies||!sourceSpecies)throw Error('Unknown Encore species or move');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,ownerSpecies.types),'normal').saveDC;
  const bonus=getAbilityModifier(effectiveScores(source).wis)+(sourceSpecies.savingThrows.includes('wis')?getProficiencyBonus(source.level)*(concentrating(source,'meditate')?2:1):0)+saveBoost(source);
  const roll=diceOwner(source.name,'WIS saving throw vs Encore DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(source,'save'),disadvantage:statusDisadvantages(source,'save','wis'),bonusDice:concentrationRollDice(source,'save',result.state)},'digital'));
  const start=nextOwnRound(state,source),turns=compiledReactionMoves.encore.turns[target.level>=17?3:target.level>=10?2:target.level>=5?1:0];
  const encored:PokemonCombatant|undefined=roll.total<dc?{...source,modifiers:[...(source.modifiers??[]).filter(m=>m.kind!=='encore'),{kind:'encore',moveId,sourceId:target.id,appliedRound:start,expiresRound:start+turns-1,expiresOnTurn:true,expiresAtEnd:true}]}:undefined;
  const message='Encore: '+source.name+' WIS '+roll.total+' vs DC '+dc+(encored?' failed; restricted to '+moveName+' for '+turns+' subsequent turn(s)':' succeeded');
  return {avoided:false,encored,state:{...result.state,combatants:result.state.combatants.map(p=>encored&&p.id===source.id?encored:p),concentrationEvents:[...(result.state.concentrationEvents??[]),message]}};
 }
 if(chosen!=='protect'&&chosen!=='detect')return {state:result.state,avoided:false};
 const attempt=repeatDefense(result.state,target,chosen,rng,forceAvoidanceFailure);
 const message=target.name+(attempt.success?' avoided ':' failed to avoid ')+moveName+' with '+repeatDefenseNames[chosen]+attempt.detail;
 return {avoided:attempt.success,state:{...attempt.state,concentrationEvents:[...(attempt.state.concentrationEvents??[]),message]}};
}

/** Offers Crafty Shield after a move proposes a condition and before it is applied. */
export function beforeStatusApplication(state:EncounterState,source:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,moveName:string,scope:string){
 const result=resolveMoveReactions(state,source,target,select,0,
  rule=>rule.stage==='before-status-application'&&rule.effect==='cancel-status',
  {incomingMove:moveName},'status:'+scope);
 return {state:result.state,cancelled:result.effects.includes('crafty-shield')};
}

function repeatDefense(state:EncounterState,target:PokemonCombatant,chosen:RepeatDefenseMove,rng:RandomSource,forceFailure=false){
 const prior=target.attemptedDefensiveReactions??[];
 if(prior.includes(chosen)){
  if(forceFailure)return {state,success:false,detail:' (bypassed)'};
  const roll=diceOwner(target.name,repeatDefenseNames[chosen]+' check',()=>rng.nextInt(1,20));
  return {state,success:roll>compiledReactionMoves[chosen].repeatThreshold,detail:' (d20 '+roll+')'};
 }
 const combatants=state.combatants.map(p=>p.id===target.id?{...p,attemptedDefensiveReactions:[...prior,chosen]}:p);
 return {state:{...state,combatants},success:!forceFailure,detail:forceFailure?' (bypassed)':''};
}

function resolveMoveReactions(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,eligible:(rule:ReactionRule)=>boolean,
 details:Pick<MoveReactionOffer,'incomingDamage'|'incomingMove'>={},scope?:string){
 let next=state;
 const effects:string[]=[];
 if(!state.rules.reactions)return {state:next,effects};
 const ordered=state.initiative.flatMap(slot=>slot.combatantIds);
 for(const actorId of ordered){
  const reactor=next.combatants.find(p=>p.id===actorId);
  if(reactor?.kind!=='pokemon'||phaseState(reactor)||reactor.id===attacker.id&&!details.incomingMove||reactor.deployment!=='active'||reactor.currentHP<=0
    ||(!next.reactionAvailable[actorId]&&!earlyQuickGuard(next,reactor))||!statusRestrictions(reactor).reactions||concentrating(reactor,'uproar')||ragePowderSources(next,reactor).length)continue;
  const moveIds=reactionMoveIds.filter(id=>{
   const rule=compiledReactionMoves[id];
   if(soundMoveBlocked(reactor,id)||!eligible(rule)||!next.reactionAvailable[actorId]&&id!=='quick-guard'||id==='quick-guard'&&(reactor.openingGuardUsed||effects.includes('quick-guard')))return false;
   if(rule.target==='self'?reactor.id!==target.id:rule.target==='self-range'?reactor.id!==target.id||!withinField(next,reactor,attacker,rule.range):reactor.sideId!==target.sideId||!withinField(next,reactor,target,rule.range))return false;
   const learned=reactor.pokemon.learnedMoves.find(m=>m.moveId===id);
   return learned&&(!next.rules.trackPP||learned.pp.kind!=='limited'||learned.pp.remaining>0);
  });
  if(!moveIds.length)continue;
  const stage=details.incomingMove?['effect',details.incomingMove,scope]:details.incomingDamage===undefined?[]:['damage'];
  const key=JSON.stringify([attacker.id,target.id,actorId,strike,...stage]);
  const moveId=select({key,actorId,moveIds,...details});
  if(!moveId)continue;
  const chosen=moveIds.find(id=>id===moveId);
  if(!chosen)throw Error('Invalid move reaction choice');
  const updated={...reactor,...(chosen==='quick-guard'?{openingGuardUsed:true}:{}),pokemon:{...reactor.pokemon,learnedMoves:reactor.pokemon.learnedMoves.map(move=>
   next.rules.trackPP&&move.moveId===moveId&&move.pp.kind==='limited'
    ?{...move,pp:{kind:'limited' as const,remaining:move.pp.remaining-1}}:move
  )}};
  const spent=next.reactionAvailable[actorId]?spendReaction(next,next.version,actorId):next;
  next={...spent,version:state.version,combatants:spent.combatants.map(actor=>actor.id===actorId?updated:actor)};
  effects.push(chosen);
 }
 return {state:next,effects};
}
