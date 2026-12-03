import {foresightType,moveEffectiveness} from './immunity-effects';
import {alliedPledgeLanded,recordAttackResult} from './attack-history';
import {damageHistoryApplies,recordDamage,type DamageHistoryRule} from './damage-history';
import {linkedConcentration,moveRestriction,concentrationAdvantage,rageDamageBonus,chargeReady,reconcileMovement,concentrationRollDice,withinField,protectedBy,concentration,concentrating,stopConcentration,normalizeConcentration,uproarPreventsSleep,withinUproar,wakeUproar,type ConcentrationMove} from './concentration';
import {effectiveScores,saveBoost,criticalBoost,powerChoices,recordActivity,withoutWorkUp,clearAcupressure} from './advanced-modifiers';
import {moveApproach,attackApproachPath,statAttackBonus,statDamageBonus,boostDamageDice,type BoostDiceRule,type BuffChoice} from './special-moves';
import {defensiveMoves,effectiveAC,effectiveSpeed,damageAfterDefense,moveDamageAfterDefense,kingsShieldActive,resetArmorChanges,moveResource,sportEffectiveness} from './defensive-effects';
import {supportMoves,battleMoveTargetEligible} from './support-moves';
import {pushAway} from './forced-movement';
import {afterAttackRoll,beforeAttackDamage,beforeAttackRoll,beforeMoveEffect,reactionMoveIds,type SelectMoveReaction} from './move-reactions';
import {rollDice,recordManualRoll} from './dice';
import { environmentAt,environmentMultiplier, environmentStatusImmune, tickEnvironment, setEnvironment } from './environment';
import { tacticalCover, coverBonus } from './targeting';
import { getAbilityModifier } from './ability-scores';
import { evaluateAbility, passiveStatusImmune } from './ability-effects';
import { faintedReplacementOptions } from './battle-completion';
import type { GameDataRegistry } from '../data/registry';
import type { MultiHitRule } from './multi-hit';
import {multiHitMoves} from './multi-hit';
import {compiledDirectMoves} from './compiled-direct-moves';
import {activePoisonClouds,areaMoves,areaTargets,insidePoisonCloud,insideSmog,validAreaPoint,directionalArea} from './area-moves';
import {conditionalDamage,type ConditionalDamage} from './conditional-damage';
import {nextAttackSources,consumeNextAttack,grantNextRoll,nextOffensePenalty,type NextRollKind} from './next-attack-effects';
import type { AbilityKey, DamageType } from '../data/types';
import type { Combatant, EncounterState, PokemonCombatant, Position, NonvolatileStatus } from './types';
import { spendTurnResource, spendMovement, completeEncounter, endTurn, spendReaction } from './encounter';
import { restoreRandom, diceOwner, diceLabel, withDice } from './random';
import { rollD20, recordManualD20, type RollSources } from './d20';
import { getMoveStats } from './move-power';
import { getProficiencyBonus } from './progression';
import { resolveAttack, resolveDamage, resolveFixedDamage, typeMultiplier } from './resolution';
import { statusRestrictions, statusDisadvantages, paralysisBlocksTurn, sleepRecovery, confusionOutcome, frozenRecovery, opportunityCandidates } from './status-rules';
import { createRulesetSnapshot, type RulesetOverrides, type RulesetPreset } from './rules';
function freeze<T>(v:T):T {if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
function active(s:EncounterState,v:number){if(s.status!=='active'||s.version!==v)throw new Error('Invalid state or stale version');}
function pokemon(s:EncounterState,id:string):PokemonCombatant {const p=s.combatants.find(c=>c.id===id);if(!p||p.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0)throw new Error('Unavailable Pokémon');return p;}
export function battlefieldDistance(a:Position,b:Position){for(const n of [...Object.values(a),...Object.values(b)])if(!Number.isSafeInteger(n))throw new Error('Invalid position');return Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.elevation-b.elevation));}
/** Spend the current action to suppress opportunity attacks against this Pokémon until turn end. */
export function disengageBattlePokemon(s:EncounterState,v:number,id:string):EncounterState {
 active(s,v);const actor=pokemon(s,id);
 if(statusRestrictions(actor).incapacitated||actor.actionForfeited)throw new Error('Incapacitated');
 const next=spendTurnResource(s,v,id,'action');
 return freeze({...next,turn:{...next.turn!,disengagedIds:[...(next.turn!.disengagedIds??[]),id]}});
}
export function moveOnGrid(s:EncounterState,v:number,id:string,destination:Position){active(s,v);const c=s.combatants.find(c=>c.id===id);if(s.rules.battlefield!=='grid'||!c?.position||destination.elevation!==c.position.elevation)throw new Error('Unsupported movement');if(s.rules.opportunityAttacks&&s.rules.reactions&&!s.turn?.disengagedIds?.includes(id))throw new Error('Manual resolution required: opportunity attacks');if(c.kind==='pokemon'&&statusRestrictions(c).incapacitated)throw new Error('Incapacitated');const next=spendMovement(s,v,id,Math.ceil(battlefieldDistance(c.position,destination)/(c.kind==='pokemon'?statusRestrictions(c).movementMultiplier:1))); return freeze({...next,combatants:next.combatants.map(x=>x.id===id?{...x,position:{...destination}}:x)});}
function withHeldItem(p:PokemonCombatant,itemId:string|undefined):PokemonCombatant{
 const {heldItemId,...pokemon}=p.pokemon;
 return {...p,pokemon:itemId===undefined?pokemon:{...pokemon,heldItemId:itemId}};
}
const handlers:Readonly<Record<string,{range:number;dice:readonly string[];type:DamageType;damageFormula?:'target-level'|'user-level-dice';damageHistory?:DamageHistoryRule;recharge?:'attacks'|'same-move';push?:number;boostDice?:BoostDiceRule;repeatDamage?:'echoed-voice'|'power-up-punch';itemEffect?:'steal'|'steal-on-failed-save'|'remove'|'swap-on-hit'|'swap-on-failed-save';noMoveBonus?:boolean;drain?:boolean|number;proneThreshold?:number;largeTargetDice?:boolean;beforeTurnOnly?:boolean;mudPenalty?:boolean;trap?:'grapple'|'restrain'|'anchor'|'switch-lock';repeat?:string;rounds?:number;stockpile?:boolean;chain?:number;ignoreDefense?:boolean;bypassAvoidance?:boolean;speedTier?:boolean;selfEffect?:'v-create'|'superpower';randomStatus?:boolean;wakeTarget?:boolean;weatherRoll?:boolean;sizeBonus?:boolean;guaranteed?:boolean;ignoreACBoosts?:boolean;allScoreBoost?:boolean;nonlethal?:boolean;missDamage?:number;permanentPenalty?:{kind:'ac'|'attack';threshold:number};save?:{ability:AbilityKey;kind:NonvolatileStatus|import('./types').VolatileStatus|'next-attack-disadvantage'|typeof nextOffensePenalty|'restrain'|'prone';mode:'damage'|'on-hit'};conditional?:ConditionalDamage;recoil?:number;nextRoll?:NextRollKind;nextThreshold?:number;criticalThreshold?:number;multi?:MultiHitRule;status?:{kind:NonvolatileStatus|import('./types').VolatileStatus;threshold:number;threshold17?:number;secondary?:NonvolatileStatus|import('./types').VolatileStatus;onMiss?:boolean}}>>=Object.freeze({pound:{range:5,dice:['1d6','1d12','2d8','4d6'],type:'normal'},peck:{range:5,dice:['1d6','1d10','2d8','5d4'],type:'flying'},'wing-attack':{range:5,dice:['1d10','2d8','5d4','4d8'],type:'flying'},cut:{range:5,dice:['1d8','2d6','4d4','3d10'],type:'normal'},scratch:{range:5,dice:['1d6','1d12','2d8','4d6'],type:'normal'},tackle:{range:5,dice:['1d6','1d10','2d8','5d4'],type:'normal'},'vine-whip':{range:15,dice:['1d6','1d12','2d8','4d6'],type:'grass'},'water-gun':{range:40,dice:['1d6','1d12','2d8','4d6'],type:'water'},ember:{range:60,dice:['1d6','1d12','2d8','4d6'],type:'fire',status:{kind:'burned',threshold:19}},
 'thunder-shock':{range:20,dice:['1d6','1d12','2d8','4d6'],type:'electric'},gust:{range:40,dice:['1d6','1d12','2d8','4d6'],type:'flying'},'fairy-wind':{range:30,dice:['1d6','1d12','2d8','4d6'],type:'fairy'},
 bite:{range:5,dice:['1d10','2d8','5d4','4d8'],type:'dark',status:{kind:'flinched',threshold:19}},astonish:{range:20,dice:['1d6','1d10','2d8','5d4'],type:'ghost',status:{kind:'flinched',threshold:15}},'poison-sting':{range:5,dice:['1d4','1d6','1d8','2d6'],type:'poison',status:{kind:'poisoned',threshold:18}},confusion:{range:50,dice:['1d8','2d6','4d4','3d10'],type:'psychic',status:{kind:'confused',threshold:15}},'powder-snow':{range:40,dice:['1d6','1d12','2d8','4d6'],type:'ice',status:{kind:'frozen',threshold:18}},lick:{range:5,dice:['1d6','1d10','2d8','5d4'],type:'ghost',status:{kind:'paralyzed',threshold:18}},'low-kick':{range:5,dice:['1d8','1d10','2d8','5d4'],type:'fighting',status:{kind:'flinched',threshold:19}},spark:{range:5,dice:['1d10','2d8','5d4','4d8'],type:'electric',status:{kind:'paralyzed',threshold:18}},
...multiHitMoves,
 ...compiledDirectMoves,
 'spider-web':{range:40,dice:['1d4','1d4','1d4','1d4'],type:'bug'},
 'fire-spin':{range:40,type:'fire',dice:['1d6','1d10','2d8','5d4']},
 ...{"aqua-tail":{"range":5,"type":"water","dice":["2d8","2d10","3d10","4d12"]},"heart-stamp":{"range":5,"type":"psychic","dice":["1d10","2d8","5d4","4d8"]},"hyper-voice":{"range":30,"type":"normal","dice":["2d8","2d10","3d10","4d12"]},"leafage":{"range":40,"type":"grass","dice":["1d6","1d12","2d8","4d6"]},"mega-kick":{"range":5,"type":"normal","dice":["2d10","3d8","4d10","7d8"]},"mega-punch":{"range":5,"type":"normal","dice":["2d6","2d8","4d6","6d6"]},"power-gem":{"range":40,"type":"rock","dice":["2d6","2d8","4d6","6d6"]},"power-whip":{"range":5,"type":"grass","dice":["2d10","3d8","4d10","7d8"]},"psyshock":{"range":30,"type":"psychic","dice":["2d6","2d8","4d6","6d6"]},"psystrike":{"range":30,"type":"psychic","dice":["2d6","2d12","4d8","8d6"]},"rock-throw":{"range":100,"type":"rock","dice":["1d8","2d6","4d4","3d10"]},"seed-bomb":{"range":30,"type":"grass","dice":["2d6","2d8","4d6","6d6"]},"slam":{"range":5,"type":"normal","dice":["2d6","2d8","4d6","6d6"]},"steel-wing":{"range":5,"type":"steel","dice":["1d12","2d8","2d12","6d6"]}},
 ...{"bubble-beam":{"range":80,"type":"water","dice":["1d10","2d8","5d4","4d8"]},"dragon-claw":{"range":5,"type":"dragon","dice":["2d6","2d8","4d6","6d6"]},"dragon-pulse":{"range":50,"type":"dragon","dice":["2d6","2d8","4d6","6d6"]},"x-scissor":{"range":5,"type":"bug","dice":["2d6","2d8","4d6","6d6"]},"air-cutter":{"range":30,"type":"flying","dice":["1d10","2d8","5d4","4d8"],"criticalThreshold":19},"karate-chop":{"range":5,"type":"fighting","dice":["1d8","2d6","4d4","3d10"],"criticalThreshold":19},"night-slash":{"range":5,"type":"dark","dice":["1d12","2d8","2d12","6d6"],"criticalThreshold":19},"psycho-cut":{"range":30,"type":"psychic","dice":["1d12","2d8","2d12","6d6"],"criticalThreshold":19},"razor-leaf":{"range":80,"type":"grass","dice":["1d8","2d6","4d4","3d10"],"criticalThreshold":19},"slash":{"range":5,"type":"normal","dice":["1d12","2d8","2d12","6d6"],"criticalThreshold":19},"cross-poison":{"range":5,"type":"poison","dice":["1d12","2d8","2d12","6d6"],"criticalThreshold":19,"status":{"kind":"poisoned","threshold":19}},"dark-pulse":{"range":30,"type":"dark","dice":["2d6","2d8","4d6","6d6"],"status":{"kind":"flinched","threshold":17}},"iron-head":{"range":5,"type":"steel","dice":["2d6","2d8","4d6","6d6"],"status":{"kind":"flinched","threshold":16}},"poison-jab":{"range":5,"type":"poison","dice":["2d6","2d8","4d6","6d6"],"status":{"kind":"poisoned","threshold":16}},"thunderbolt":{"range":60,"type":"electric","dice":["2d8","2d10","3d10","4d12"],"status":{"kind":"paralyzed","threshold":19}},"water-pulse":{"range":30,"type":"water","dice":["1d10","2d8","5d4","4d8"],"status":{"kind":"confused","threshold":17}}},
 'string-shot':{range:60,dice:['1d4','1d4','1d4','1d4'],type:'bug'},
 'quick-attack':{range:5,noMoveBonus:true,dice:['1d4','1d6','1d8','1d10'],type:'normal'},
 'charge-beam':{range:80,dice:['1d8','2d6','4d4','3d10'],type:'electric'},'fake-out':{range:5,dice:['1d6','1d12','2d8','4d6'],type:'normal',status:{kind:'flinched',threshold:1}},'feint-attack':{range:5,dice:['1d10','2d8','5d4','4d8'],type:'dark'},
 absorb:{range:5,dice:['1d4','2d4','1d12','4d4'],type:'grass',drain:true},'mega-drain':{range:50,dice:['1d6','1d12','2d8','4d6'],type:'grass',drain:true},'giga-drain':{range:50,dice:['2d6','2d8','2d12','6d6'],type:'grass',drain:true},'leech-life':{range:5,dice:['2d6','2d8','4d6','6d6'],type:'bug',drain:true},'drain-punch':{range:5,dice:['1d12','2d8','2d12','6d6'],type:'fighting',drain:true},'horn-leech':{range:5,dice:['1d12','2d8','2d12','6d6'],type:'grass',drain:true},'draining-kiss':{range:5,dice:['1d8','2d6','4d4','3d10'],type:'fairy',drain:true}
});
const statusSaves:Readonly<Record<string,{range:number;ability:AbilityKey;kind:NonvolatileStatus|import('./types').VolatileStatus}>>={hypnosis:{range:30,ability:'wis',kind:'asleep'},'thunder-wave':{range:60,ability:'con',kind:'paralyzed'},supersonic:{range:40,ability:'wis',kind:'confused'},'scary-face':{range:60,ability:'wis',kind:'paralyzed'},confide:{range:40,ability:'wis',kind:'confused'},'grass-whistle':{range:30,ability:'wis',kind:'asleep'},'lovely-kiss':{range:60,ability:'cha',kind:'asleep'},'poison-powder':{range:40,ability:'con',kind:'poisoned'},'sleep-powder':{range:40,ability:'con',kind:'asleep'},'sweet-kiss':{range:5,ability:'cha',kind:'confused'},glare:{range:100,ability:'wis',kind:'paralyzed'},swagger:{range:40,ability:'wis',kind:'confused'},'venom-drench':{range:20,ability:'con',kind:'poisoned'}};
function inflictStatus(p:PokemonCombatant,kind:NonvolatileStatus|import('./types').VolatileStatus,sourceId:string,s:EncounterState,registry:GameDataRegistry){return kind==='asleep'||kind==='confused'||kind==='flinched'?applyVolatile(p,kind,sourceId,s.turn!.round,s,registry):applyNonvolatile(p,kind,sourceId,s.turn!.round,registry,s);}
function grantTargetNextRoll(target:PokemonCombatant,kind:NextRollKind){
 return (kind==='next-attack-disadvantage'||kind===nextOffensePenalty)&&protectedBy(target,'mist')?target:grantNextRoll(target,kind);
}
const debuffs: Readonly<Record<string,number>>={growl:100,leer:60,"tail-whip":100,"sand-attack":30,charm:80,"fake-tears":50,"metal-sound":50,"sweet-scent":30,"mean-look":50};
export function battleMoveRange(registry:GameDataRegistry,actor:PokemonCombatant,moveId:string):number|undefined {
 const definition=registry.getMove(moveId),species=registry.getSpecies(actor.pokemon.speciesId);if(!definition||!species||(!handlers[moveId]&&!debuffs[moveId]&&!statusSaves[moveId]&&!supportMoves[moveId]&&moveId!=='struggle'))return undefined;
 const approach=moveApproach(moveId);
 if(approach)return approach.targetRange??((species.size==='huge'||species.size==='gargantuan'?10:5)+approach.distance);
 return definition.range.trim().toLowerCase()==='melee'?(species.size==='huge'||species.size==='gargantuan'?10:5):handlers[moveId]?.range??debuffs[moveId]??statusSaves[moveId]?.range??supportMoves[moveId]?.range??60;
}
export function battleMoveTiming(s:EncounterState,actor:Combatant,moveId:string,timing:string|undefined,targetId?:string){const rule=handlers[moveId];if(rule?.repeat&&rule.repeat!=='scaled'&&s.combatants.some(c=>(targetId===undefined||c.id===targetId)&&c.modifiers?.some(m=>m.kind===rule.trap&&m.sourceId===actor.id&&m.moveId===moveId&&m.lastUseRound!==s.turn?.round)))return '1 bonus action';return timing;}
function startRecharge(actor:PokemonCombatant,rule:'attacks'|'same-move',moveId:string,round:number):PokemonCombatant{
 const kind=rule==='attacks'?'attack-recharge':'move-recharge';
 const modifiers=(actor.modifiers??[]).filter(m=>m.kind!==kind||kind==='move-recharge'&&m.moveId!==moveId);
 return {...actor,modifiers:[...modifiers,{kind,moveId,expiresRound:round+1,expiresOnTurn:true,expiresAtEnd:true}]};
}
export function moveBlockedByRecharge(actor:Combatant,moveId:string){
 if(actor.modifiers?.some(m=>m.kind==='move-recharge'&&m.moveId===moveId))return true;
 if(!actor.modifiers?.some(m=>m.kind==='attack-recharge'))return false;
 const handler=handlers[moveId],area=areaMoves[moveId];
 return moveId==='struggle'||!!handler&&handler.itemEffect!=='swap-on-failed-save'||!!area?.dice&&!area.sleepPool;
}
export function supportedBattleMoves(){return Object.freeze([...Object.keys(handlers),...Object.keys(debuffs),...Object.keys(statusSaves),...Object.keys(supportMoves),...reactionMoveIds,'struggle']);}
export function applyDamage(p:PokemonCombatant,amount:number,alreadyAdjusted=false,state?:EncounterState,sourceId?:string):PokemonCombatant {if(!alreadyAdjusted)amount=damageAfterDefense(p,amount);if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Invalid damage');const absorbed=Math.min(p.temporaryHP,amount);let next={...p,temporaryHP:p.temporaryHP-absorbed,currentHP:Math.max(0,p.currentHP-(amount-absorbed))};if(state&&(next.currentHP<p.currentHP||next.temporaryHP<p.temporaryHP))next=recordDamage(next,state,sourceId);return freeze(amount>0?(next.currentHP===0?withoutWorkUp(recordActivity(next)):recordActivity(next)):next);}
export function applyNonvolatile(p:PokemonCombatant,kind:NonvolatileStatus,sourceId:string,round:number,registry:GameDataRegistry,state?:EncounterState){if(protectedBy(p,'safeguard')||state&&(environmentStatusImmune(state,p,kind)||passiveStatusImmune(state,p,kind,registry)))return p;const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw new Error('Unknown species');const immune=kind==='burned'?['fire']:kind==='poisoned'?['poison','steel']:kind==='frozen'?['ice']:['electric'];if(p.nonvolatile||((p.statusGrace?.[kind]??0)>0)||species.types.some(t=>immune.includes(t)))return p;const next={...p,nonvolatile:{kind,sourceId,appliedRound:round}};return freeze(kind==='frozen'?stopConcentration(withoutWorkUp(next)):next);}
export function battleOutcome(s:EncounterState){if(s.status==='completed'&&s.result)return {finished:true,winner:s.result.winner};const sides=[...new Set(s.combatants.filter(c=>c.kind==='pokemon').map(c=>c.sideId))];const alive=sides.filter(side=>s.combatants.some(c=>c.kind==='pokemon'&&c.sideId===side&&c.currentHP>0));return alive.length<=1?{finished:true,winner:alive[0]??null}:{finished:false,winner:null};}
type BattleMoveInput={actorId:string;targetId:string;moveId:string;movePower?:AbilityKey;buffChoice?:BuffChoice;areaPoint?:Position;selectMoveReaction?:SelectMoveReaction;manualAttack?:readonly number[];manualDamage?:readonly (readonly number[])[];manualConfusion?:number;reaction?:boolean;manualSleep?:number;manualAbility?:number;declineAbility?:boolean;manualSequence?:readonly (number|null)[]};
function executeBattleMoveCore(s:EncounterState,v:number,registry:GameDataRegistry,input:BattleMoveInput,completeOnOutcome=true){
 active(s,v);const actor=pokemon(s,input.actorId);let target=pokemon(s,input.targetId);if(!battleMoveTargetEligible(actor,target,input.moveId))throw new Error('Invalid move target');
 if(concentrating(actor,'uproar'))throw Error('Uproar prevents using other moves');
 const definition=registry.getMove(input.moveId),handler=handlers[input.moveId],struggle=input.moveId==='struggle';if(!definition||(!handler&&!struggle&&!debuffs[input.moveId]&&!statusSaves[input.moveId]&&!supportMoves[input.moveId]))throw new Error('Manual resolution required: unsupported move');
 const restriction=moveRestriction(s,actor,input.moveId,target.id,!!handler&&(handler.dice.length>0||handler.damageFormula==='target-level')&&!['string-shot','spider-web'].includes(input.moveId)||struggle,input.buffChoice);if(restriction)throw Error(restriction);
 for(const [owner,counterpart] of [[actor,target],[target,actor]]){const effects=evaluateAbility({hook:'before-attack',state:s,owner,counterpart,moveId:input.moveId},registry);const manual=effects.find(effect=>effect.kind==='manual');if(manual?.kind==='manual')throw new Error(`Manual resolution required: ${manual.reason}`);}
 if(statusRestrictions(actor).incapacitated||(!input.reaction&&actor.actionForfeited))throw new Error('Incapacitated');if(input.reaction&&(!statusRestrictions(actor).reactions||definition.timing.trim().toLowerCase()!=='1 action'||(!struggle&&(!handler||handler.itemEffect==='swap-on-failed-save'||handler.save?.mode==='damage'||definition.range.trim().toLowerCase()!=='melee'))))throw new Error('Invalid reaction move');
 const species=registry.getSpecies(actor.pokemon.speciesId),defender=registry.getSpecies(target.pokemon.speciesId);if(!species||!defender)throw new Error('Unknown species');
 if(input.moveId==='bulk-up'&&(input.buffChoice!=='attack'&&input.buffChoice!=='ac'))throw new Error('Choose Bulk Up attack or AC');
 if(input.moveId==='power-trick'&&!powerChoices.some(k=>k===input.buffChoice))throw new Error('Choose a non-Constitution ability score');
 if(input.moveId!=='bulk-up'&&input.moveId!=='power-trick'&&input.buffChoice!==undefined&&(input.moveId!=='strength'||input.buffChoice!=='no-push'))throw new Error('Invalid buff choice');
 const currentAreaRule=areaMoves[input.moveId];
 if(moveBlockedByRecharge(actor,input.moveId))throw Error('Recharging prevents attacks');
 const areaPointRange=currentAreaRule?.pointRange;
 if(areaPointRange!==undefined&&s.rules.battlefield==='grid'){
  if(!actor.position||!input.areaPoint||!validAreaPoint(s,actor.position,input.areaPoint,areaPointRange,directionalArea(currentAreaRule)))throw Error('Choose a legal area point in range');
 }else if(input.areaPoint)throw Error('Unexpected area point');
 const meleeReach=species.size==='huge'||species.size==='gargantuan'?10:5;
 const approach=moveApproach(input.moveId);
 const quickPath=approach?attackApproachPath(s,actor,target,meleeReach,approach):[];
 if(!quickPath)throw new Error('No legal '+definition.name+' route');
 const attackPosition=quickPath[quickPath.length-1]??actor.position;
 if(s.rules.battlefield==='grid'){if(!attackPosition||!target.position||battlefieldDistance(attackPosition,target.position)>(input.reaction||approach?meleeReach:battleMoveRange(registry,actor,input.moveId)!))throw new Error('Target out of range');}
 const cover=actor.id!==target.id&&attackPosition&&target.position?tacticalCover(quickPath.length?{...s,combatants:s.combatants.map(c=>c.id===actor.id?{...c,position:attackPosition}:c)}:s,attackPosition,target.position):'none';if(cover==='full')throw new Error('Target has full cover (line of sight blocked)');
 const repeatEffect=handler?.repeat&&!input.reaction?target.modifiers?.find(m=>m.kind===handler.trap&&m.sourceId===actor.id&&m.moveId===input.moveId):undefined;if(repeatEffect?.lastUseRound===s.turn!.round)throw Error('Continuation requires a subsequent turn');const continuation=!!repeatEffect;const bonusContinuation=continuation&&handler?.repeat!=='scaled';
 const learned=actor.pokemon.learnedMoves.find(m=>m.moveId===input.moveId);if(!struggle&&!learned)throw new Error('Move not learned');if(s.rules.trackPP&&learned?.pp.kind==='limited'&&learned.pp.remaining<=0&&!struggle)throw new Error('No PP');
 if(s.rules.rollMode!=='manual'&&(input.manualAttack||input.manualDamage))throw new Error('Manual rolls disabled');
 let next=input.reaction?spendReaction(s,v,actor.id):spendTurnResource(s,v,actor.id,bonusContinuation?'bonus-action':moveResource(definition.timing));const rng=restoreRandom(s.rngState);let acting=actor;if(actor.volatile.some(x=>x.kind==='confused')){const result=confusionOutcome(diceOwner(actor.name,'Confusion check',()=>statusFace(s,rng,20,input.manualConfusion)),actor.level);if(result.recovered)acting=recover(actor,'confused',2);if(result.forfeit){const hurt={...concentrationDamage(applyDamage(actor,result.selfDamage,false,s),result.selfDamage,rng,registry,s),actionForfeited:true};let state:EncounterState=freeze({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?hurt:c),turn:{...next.turn!,resources:s.rules.initiative==='shared'?s.turn!.resources:{actionAvailable:false,bonusActionAvailable:false}}});const outcome=battleOutcome(state);if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});return freeze({state,save:undefined,attack:undefined,damage:undefined,amount:0,outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});}} if(quickPath.length){acting={...acting,position:attackPosition};next={...next,combatants:next.combatants.map(c=>c.id===actor.id?acting:c)};} const support=supportMoves[input.moveId];
 const useForesight=definition.typing.kind==='fixed'&&foresightType(definition.typing.type)&&!!acting.modifiers?.some(m=>m.kind==='foresight');
 if(useForesight){acting={...acting,modifiers:acting.modifiers?.filter(m=>m.kind!=='foresight')};next={...next,combatants:next.combatants.map(c=>c.id===acting.id?acting:c)};}
 const offensive=!!(handler||struggle||debuffs[input.moveId]||statusSaves[input.moveId]||
  (support?.effect==='concentration'&&['disable','feather-dance','imprison','taunt'].includes(input.moveId))||support?.effect==='miracle-eye'||
  (currentAreaRule?.ability&&!currentAreaRule.cloud));
 const penalized=offensive&&acting.modifiers?.some(m=>m.kind===nextOffensePenalty);
 const penaltySources=penalized?['Next offensive move penalty']:[];
 if(penalized){
  acting={...acting,modifiers:acting.modifiers?.filter(m=>m.kind!==nextOffensePenalty)};
  next={...next,combatants:next.combatants.map(c=>c.id===acting.id?acting:c)};
 }
 if(support&&areaMoves[input.moveId]){
  const rule=areaMoves[input.moveId];
  const used:PokemonCombatant={...recordActivity(acting),pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
  const caster:PokemonCombatant=rule.recharge?startRecharge(used,rule.recharge,input.moveId,s.turn!.round):used;
  let state:EncounterState={...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c)};
  let targets=areaTargets(state,used,rule,registry,input.areaPoint);
  const messages:string[]=[],select=input.selectMoveReaction;
  const avoidEffect=(p:PokemonCombatant)=>{
   if(!select||(p.id===caster.id&&!rule.ability))return false;
   const reaction=beforeMoveEffect(state,caster,p,select,definition.name,rng,'area');
   state=reaction.state;
   return reaction.avoided;
  };
  if(select&&!rule.cloud&&!rule.sleepPool&&!rule.cure&&!rule.sport){
   targets=targets.flatMap(p=>avoidEffect(p)?[]:[pokemon(state,p.id)]);
  }
  if(rule.cloud){
   const stats=getMoveStats(actor.level,effectiveScores(used),definition.movePower,species.types,rule.type,input.movePower);
   const expiresRound=s.turn!.round+(rule.cloud==='smog'?1:10);
   if(rule.cloud==='poison-gas'){
    const owner=stopConcentration(used);
    state={...state,combatants:state.combatants.map(c=>c.id===owner.id?{...owner,modifiers:[...(owner.modifiers??[]),{kind:'poison-gas',expiresRound,expiresOnTurn:true}]}:c)};
   }
   const tier=actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0;
   const clouds=activePoisonClouds(state).filter(cloud=>cloud.moveId!==rule.cloud||cloud.ownerId!==actor.id);
   state={...state,poisonClouds:[...clouds,{moveId:rule.cloud,ownerId:actor.id,point:input.areaPoint,expiresRound,dice:rule.dice![tier],dc:stats.saveDC,damageBonus:stats.damageBonus}]};
   messages.push(input.areaPoint?'Cloud formed at '+input.areaPoint.x+', '+input.areaPoint.y+' ft':'Cloud formed');
  }else if(rule.sport){
   const kind=rule.sport;
   const affected=new Set(targets.map(p=>p.id));
   state={...state,combatants:state.combatants.map(c=>{
    if(c.kind!=='pokemon'||!affected.has(c.id))return c;
    messages.push(c.name+' gained '+definition.name+' protection');
    return {...c,modifiers:[...(c.modifiers??[]).filter(effect=>effect.kind!==kind),{kind,expiresRound:s.turn!.round+10}]};
   })};
  }else if(rule.sleepPool){
   const [count,sides]=rule.dice![actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0].split('d').map(Number);
   const expr={count,sides,modifier:0};
   const roll=input.manualDamage?.[0]
    ?recordManualRoll(expr,input.manualDamage[0])
    :diceOwner(used.name,definition.name+' HP pool',()=>rollDice(expr,rng,'digital'));
   let remaining=roll.total;
   messages.push(definition.name+' rolled '+remaining+' HP');
   for(const candidate of targets.sort((a,b)=>a.currentHP-b.currentHP||a.id.localeCompare(b.id))){
    let p=candidate;
    if(p.volatile.some(effect=>effect.kind==='asleep'))continue;
    if(p.currentHP>remaining)break;
    if(avoidEffect(p))continue;
    p=pokemon(state,p.id);
    const updated=inflictStatus(p,'asleep',used.id,state,registry);
    if(updated===p)continue;
    remaining-=p.currentHP;
    messages.push(p.name+' fell asleep');
    state={...state,combatants:state.combatants.map(c=>c.id===p.id?updated:c)};
   }
  }else if(rule.cure){
   state={...state,combatants:state.combatants.map(c=>{
    if(c.kind!=='pokemon'||!targets.some(t=>t.id===c.id))return c;
    messages.push(c.name+': cured '+[...(c.nonvolatile?[c.nonvolatile.kind]:[]),...c.volatile.map(m=>m.kind)].join(', '));
    return {...c,nonvolatile:undefined,volatile:[],paralysisBlocked:false};
   })};
  }else{
   const stats=getMoveStats(actor.level,effectiveScores(used),definition.movePower,species.types,rule.type,input.movePower),ability=rule.ability!;
   const saves=targets.map(p=>{
    const targetSpecies=registry.getSpecies(p.pokemon.speciesId);if(!targetSpecies)throw Error('Unknown species');
    const origin=directionalArea(rule)?used.position:input.areaPoint??used.position;
    const cover=origin&&p.position?tacticalCover(state,origin,p.position):'none';
    const bonus=getAbilityModifier(effectiveScores(p)[ability])+(targetSpecies.savingThrows.includes(ability)?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p)+(ability==='dex'?coverBonus(cover):0);
    const save=diceOwner(p.name,definition.name+' '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:[...concentrationAdvantage(p,'save'),...penaltySources],disadvantage:[...statusDisadvantages(p,'save',ability),...(ability==='wis'&&concentrating(used,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(p,'save',state)},'digital'));
    return {p,targetSpecies,save,success:save.total>=stats.saveDC};
   });
   let subtotal=rule.fixed??0;
   if(rule.dice&&saves.some(x=>!x.success||rule.half)){
    const [count,sides]=rule.dice[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0].split('d').map(Number);
    const boost=evaluateAbility({hook:'before-attack',state,owner:used,moveId:input.moveId,damageType:rule.type},registry).some(e=>e.kind==='double-stab');
    const stab=stats.stab+(boost||concentrating(used,'calm-mind')||concentrating(used,'tail-glow')||chargeReady(used,state)?stats.stab:0);
    const sharedDamage=diceOwner(used.name,definition.name+' shared area damage',()=>resolveDamage({count,sides,modifier:0},stats.modifier+stab+statDamageBonus(used)+rageDamageBonus(used),1,false,rng,{burned:used.nonvolatile?.kind==='burned',digital:true}));
    subtotal=Math.min(...sharedDamage.rolls.map(roll=>roll.total));
   }
   let damageDealt=0;
   for(const {p,targetSpecies,save,success} of saves){
    let amount=0,updated=p;
    if(!rule.statusOnly&&(!success||rule.half)){
     const mult=sportEffectiveness(p,rule.type,moveEffectiveness(state,used,p,rule.type,targetSpecies,registry,useForesight));
     const extraMove=rule.doubleMoveMargin!==undefined&&stats.saveDC-save.total>=rule.doubleMoveMargin?stats.modifier:0;
     const perTargetSubtotal=Math.max(0,subtotal+extraMove);
     amount=Math.floor(Math.floor(Math.floor(perTargetSubtotal*(success?0.5:1))*mult)*environmentMultiplier(state,used,p,rule.type));
     for(const effect of evaluateAbility({hook:'before-damage',state,owner:p,counterpart:used,moveId:input.moveId,damageType:rule.type,amount},registry))if(effect.kind==='damage-multiplier')amount=Math.floor(amount*effect.multiplier);
     amount=moveDamageAfterDefense(p,amount,rule.type,mult);
     updated=concentrationDamage(applyDamage(p,amount,true,state,used.id),amount,rng,registry,state);
     if(amount>0&&updated.currentHP>0&&updated.volatile.some(m=>m.kind==='asleep')&&sleepRecovery(diceOwner(updated.name,'Sleep recovery',()=>statusFace(s,rng,20))))updated=recover(updated,'asleep');
    }
    if(rule.cureBurn&&updated.nonvolatile?.kind==='burned')updated=recover(updated,'burned');
    damageDealt+=p.currentHP-updated.currentHP+p.temporaryHP-updated.temporaryHP;
    if(rule.push&&!success&&updated.currentHP>0)updated=pushAway(state,used.position,updated,rule.push);
    if(rule.status&&!success&&stats.saveDC-save.total>=(rule.margin??0)&&updated.currentHP>0){
     const previousStatus=updated.nonvolatile;
     updated=rule.status==='prone'?knockProne(updated):rule.status==='next-attack-disadvantage'?grantTargetNextRoll(updated,rule.status):inflictStatus(updated,rule.status,used.id,state,registry);
     if(rule.doublePoison&&!previousStatus&&updated.nonvolatile?.kind==='poisoned')updated={...updated,nonvolatile:{...updated.nonvolatile,poisonDamageMultiplier:2}};
    }
    messages.push(p.name+' '+ability.toUpperCase()+' '+save.total+' vs '+stats.saveDC+(success?' success':' failed')+', '+amount+' damage');
    state={...state,combatants:state.combatants.map(c=>c.id===p.id?updated:c)};
   }
   if(rule.drain){
    const healed=Math.min(Math.floor(damageDealt/2),used.level*5,used.maximumHP-used.currentHP);
    state={...state,combatants:state.combatants.map(c=>c.id===used.id?{...c,currentHP:used.currentHP+healed}:c)};
    messages.push(used.name+' restored '+healed+' HP');
   }
  }
  if(rule.nextOffensePenalty){
   state={...state,combatants:state.combatants.map(c=>c.kind==='pokemon'&&c.id===caster.id&&c.currentHP>0?grantNextRoll(c,nextOffensePenalty):c)};
   messages.push(caster.name+' has a penalty on its next offensive move');
  }
  state=freeze(normalizeConcentration({...state,rngState:rng.snapshot()},s));const outcome=battleOutcome(state);
  if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
  return freeze({state,attack:undefined,damage:undefined,save:undefined,amount:0,supportMessage:messages.length?messages.join(' | '):'No creatures in area',outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});
 }
 if(input.selectMoveReaction&&actor.id!==target.id){
  const reaction=beforeMoveEffect(next,acting,target,input.selectMoveReaction,definition.name,rng,'target',handler?.bypassAvoidance);
  next=reaction.state;
  target=pokemon(next,target.id);
  if(reaction.avoided){
   let used:PokemonCombatant={...recordActivity(acting),...(!support&&!debuffs[input.moveId]&&!statusSaves[input.moveId]?{helped:false}:{}),
    pokemon:{...acting.pokemon,learnedMoves:acting.pokemon.learnedMoves.map(move=>s.rules.trackPP&&!struggle&&move.moveId===input.moveId&&move.pp.kind==='limited'?{...move,pp:{kind:'limited' as const,remaining:move.pp.remaining-1}}:move)}};
   if(handler?.recharge)used=startRecharge(used,handler.recharge,input.moveId,s.turn!.round);
   if(support?.effect==='concentration'||support?.effect==='odor-sleuth'||input.moveId==='fire-spin')used=stopConcentration(used);
   if(handler?.selfEffect){const kind=handler.selfEffect;used={...used,modifiers:[...(used.modifiers??[]).filter(m=>m.kind!==kind),{kind,expiresRound:kind==='v-create'?s.turn!.round+1:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};}
   const state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===used.id?used:c)},s));
   return freeze({state,save:undefined,attack:undefined,damage:undefined,amount:0,supportMessage:'The target avoided '+definition.name,outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
  }
 }
 if(support){
  const used={...acting,pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
  let recipient=actor.id===target.id?used:target, caster=used, message='';
  const before=recipient.currentHP;
  if(support.effect==='aim'){
   const kind=input.moveId as 'lock-on'|'mind-reader';
   caster={...recordActivity(caster),modifiers:[...(caster.modifiers??[]).filter(m=>m.kind!=='lock-on'&&m.kind!=='mind-reader'),{kind,expiresRound:s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true,...(kind==='lock-on'?{targetId:target.id}:{})}]};
   if(recipient.id===caster.id)recipient=caster;
   message=definition.name+' prepares one guaranteed attack roll on your next turn';
  }else if(support.effect==='aromatic-mist'){
   const sides=actor.level>=10?6:4;
   const eligible=s.combatants.filter(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId===actor.sideId&&withinField(s,actor,c,5));
   const grant=<T extends Combatant>(p:T):T=>({...p,modifiers:[...(p.modifiers??[]).filter(m=>m.kind!=='aromatic-mist'||m.sourceId!==actor.id),{kind:'aromatic-mist',sourceId:actor.id,amount:sides,expiresRound:s.turn!.round+10,expiresOnTurn:true}]});
   caster=grant(recordActivity(caster));recipient=caster;
   const ids=new Set(eligible.map(c=>c.id));next={...next,combatants:next.combatants.map(c=>ids.has(c.id)?grant(c):c)};
   message='Aromatic Mist grants '+eligible.map(c=>c.name).join(', ')+' a d'+sides+' bonus on saves';
  }else if(support.effect==='foresight'){
   recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='foresight'),{kind:'foresight',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};
   message='Foresight is ready for the next Normal, Fighting, or Ghost move';
  }else if(support.effect==='odor-sleuth'){
   caster=stopConcentration(recordActivity(caster));
   recipient=resetArmorChanges(recipient,true);
   caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'odor-sleuth',targetId:recipient.id,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
   message='Odor Sleuth: '+recipient.name+' cannot activate AC-boosting moves; nearby type immunities overridden';
  }else if(support.effect==='miracle-eye'){
   const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'psychic',input.movePower);
   const bonus=getAbilityModifier(effectiveScores(target).wis)+(defender.savingThrows.includes('wis')?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
   const sources={advantage:[...concentrationAdvantage(target,'save'),...penaltySources],disadvantage:[...statusDisadvantages(target,'save','wis'),...(concentrating(actor,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(target,'save',s)};
   const roll=s.rules.rollMode==='manual'?recordManualD20(bonus,input.manualAttack??[],sources):diceOwner(target.name,'Miracle Eye WIS saving throw',()=>rollD20(bonus,rng,sources,'digital'));
   const success=roll.total>=stats.saveDC;
   if(!success){recipient=resetArmorChanges(recipient,false);recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='miracle-eye'),{kind:'miracle-eye',expiresRound:s.turn!.round+10,expiresOnTurn:true}]};}
   const state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===recipient.id?recipient:c.id===caster.id?caster:c)},s));
   return freeze({state,save:{roll,dc:stats.saveDC,success,ability:'wis' as const},attack:undefined,damage:undefined,amount:0,supportMessage:success?'Miracle Eye resisted':'Miracle Eye reset AC modifiers and applicable type immunities',outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
  }else if(support.effect==='concentration'){
   const kind=input.moveId as ConcentrationMove;
   if(['disable','feather-dance','imprison','taunt'].includes(kind)){
    const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'typeless',input.movePower);
    const ability='wis' as const,bonus=getAbilityModifier(effectiveScores(target).wis)+(defender.savingThrows.includes(ability)?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
    const sources={advantage:[...concentrationAdvantage(target,'save'),...penaltySources],disadvantage:[...statusDisadvantages(target,'save',ability),...(concentrating(actor,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(target,'save',s)};
    const save=s.rules.rollMode==='manual'?recordManualD20(bonus,input.manualAttack??[],sources):diceOwner(target.name,'WIS saving throw',()=>rollD20(bonus,rng,sources,'digital'));
    const success=save.total>=stats.saveDC;let disabled:string|undefined;
    caster=stopConcentration(recordActivity(caster));
    if(!success&&!(kind==='feather-dance'&&protectedBy(target,'mist'))){
     if(kind==='disable'){const moves=[...target.pokemon.learnedMoves].sort((a,b)=>(registry.getMove(a.moveId)?.name??a.moveId).localeCompare(registry.getMove(b.moveId)?.name??b.moveId));if(moves.length>0){const sides=moves.length>4?6:4;let face:number,attempt=0;do{if(++attempt>1000)throw Error('Disable reroll limit');face=diceOwner(actor.name,'Disable move selection',()=>diceLabel('Disable d'+sides,()=>rng.nextInt(1,sides)));}while(face>Math.min(moves.length,5));disabled=moves[face-1].moveId;}}
     if(kind!=='disable'||disabled)caster={...caster,modifiers:[...(caster.modifiers??[]),{kind,targetId:target.id,expiresRound:s.turn!.round+10,expiresOnTurn:true,...(disabled?{moveId:disabled}:{})}]};
    }
    const state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===caster.id?caster:c)},s));
    return freeze({state,save:{roll:save,dc:stats.saveDC,success,ability},attack:undefined,damage:undefined,amount:0,supportMessage:target.name+' WIS '+save.total+' vs DC '+stats.saveDC+(success?' resisted':disabled?' - disabled '+disabled:kind==='disable'?' - no learned moves':kind==='feather-dance'&&protectedBy(target,'mist')?' - Mist prevented penalty':' - '+definition.name+' applied'),outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
   }
   caster=stopConcentration(caster);
   const effect=kind==='uproar'||kind==='acid-armor'?getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,kind==='acid-armor'?'poison':'normal',input.movePower):undefined;
   const rounds=kind==='charge'?1:kind==='uproar'||kind==='geomancy'?3:10;
   caster={...caster,modifiers:[...(caster.modifiers??[]),{kind,expiresRound:s.turn!.round+rounds,expiresOnTurn:true,...(kind==='charge'?{expiresAtEnd:true,amount:0}:{}),...(kind==='growth'?{targetId:recipient.id}:{}),...(kind==='uproar'&&useForesight?{ignoreTypeImmunity:true}:{}),...(effect?{dc:effect.saveDC,...(kind==='uproar'?{amount:effect.damageBonus}:{})}:{})}]};
   if(actor.id===target.id)recipient=caster;
   message=definition.name+' concentration started ('+rounds+' rounds)'+(kind==='growth'?' on '+recipient.name:'');
  }else if(support.effect==='stockpile'){
   const mods=recipient.modifiers??[],count=mods.filter(m=>m.kind==='stockpile').length;recipient={...recipient,modifiers:count>=3?mods:[...mods,{kind:'stockpile',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};message='Stockpile: '+Math.min(count+1,3)+' energy stacks and AC bonus';
  }else if(support.effect==='weather'){
   const weather=input.moveId==='rain-dance'?'rain':'sun';next={...setEnvironment(next,next.version,'weather',weather,5),version:next.version};message=definition.name+' changed weather for five rounds';
  }else if(support.effect==='timed-buff'){
   const kind=input.moveId as 'kinesis'|'aurora-veil';recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!==kind),{kind,expiresRound:s.turn!.round+(kind==='kinesis'?10:3),expiresOnTurn:true}]};message=definition.name+' active';
  }else if(support.effect==='ingrain'){
   const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'typeless',input.movePower);recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='ingrain'),{kind:'ingrain',amount:3,dc:stats.modifier,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};message='Ingrain: rooted for three turns; healing at turn end';
  }else if(support.effect==='delayed'){
   caster=recordActivity(caster);recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='yawn'),{kind:'yawn',sourceId:actor.id,amount:s.turn!.round+(s.initiative[s.turn!.slotIndex].combatantIds.includes(target.id)?1:0),expiresRound:Number.MAX_SAFE_INTEGER}]};message=recipient.name+' will fall asleep at the end of its next turn';
  }else if(support.effect==='field'){
   const kind=input.moveId as 'safeguard'|'mist';
   const protect=(p:PokemonCombatant):PokemonCombatant=>({...p,modifiers:[...(p.modifiers??[]).filter(m=>m.kind!==kind),{kind,sourceId:actor.id,expiresRound:s.turn!.round+(kind==='safeguard'?3:10)}]});
   if(kind==='mist'){recipient=protect(recipient);message=recipient.name+' protected from new negative stat modifiers for 1 minute';}
   else{
    const affected=s.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId===actor.sideId&&withinField(s,actor,c,50));
    const ids=new Set(affected.map(c=>c.id));recipient=protect(recipient);
    next={...next,combatants:next.combatants.map(c=>c.kind==='pokemon'&&ids.has(c.id)?protect(c):c)};
    message='Safeguard protects '+affected.map(c=>c.name).join(', ')+' from new negative conditions for 3 rounds';
   }
  }else if(support.heal){
   const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'typeless',input.movePower);
   const [baseCount,sides]=support.heal[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0].split('d').map(Number);const count=baseCount*(input.moveId==='swallow'?recipient.modifiers?.filter(m=>m.kind==='stockpile').length??0:1);
   const expr={count,sides,modifier:stats.modifier*(support.grassy&&environmentAt(s).terrain==='grassy'||input.moveId==='shore-up'&&environmentAt(s).weather==='sandstorm'?2:1)};
   const heal=s.rules.rollMode==='manual'?recordManualRoll(expr,input.manualDamage?.[0]??[]):diceOwner(actor.name,'Healing roll',()=>diceLabel('Healing '+count+'d'+sides+' ('+expr.modifier+')',()=>rollDice(expr,rng,s.rules.rollMode==='digital'?'digital':'automatic')));
   recipient={...recipient,currentHP:Math.min(recipient.maximumHP,recipient.currentHP+Math.max(0,heal.total))};if(input.moveId==='swallow')recipient={...recipient,modifiers:recipient.modifiers?.filter(m=>m.kind!=='stockpile')};if(input.moveId==='rest')recipient=applyVolatile(recipient,'asleep',actor.id,s.turn!.round,s,registry);
   message=recipient.name+' restored '+(recipient.currentHP-before)+' HP (rolled '+heal.rolls.join(' + ')+'; MOVE '+expr.modifier+'; total '+heal.total+')';
  }else if(support.effect==='defense'){
   const rule=defensiveMoves[input.moveId],kind=input.moveId as 'harden'|'defense-curl'|'iron-defense'|'autotomize'|'rock-polish';
   const effects=recipient.modifiers??[];let amount=0;
   if(rule.dice){const sides=rule.dice[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0],expr={count:1,sides,modifier:getAbilityModifier(actor.abilityScores.con)};const roll=s.rules.rollMode==='manual'?recordManualRoll(expr,input.manualDamage?.[0]??[]):diceOwner(actor.name,'Harden reduction',()=>diceLabel('Harden 1d'+sides,()=>rollDice(expr,rng,s.rules.rollMode==='digital'?'digital':'automatic')));amount=Math.max(0,roll.total);}
   const existing=effects.filter(m=>m.kind===kind);const kept=rule.stacks===1?effects.filter(m=>m.kind!==kind):effects;
   recipient={...recipient,modifiers:rule.stacks>1&&existing.length>=rule.stacks?effects:[...kept,{kind,expiresRound:s.turn!.round+rule.rounds,expiresOnTurn:true,...(rule.dice?{amount}:{})}]};
   message=kind==='harden'?'Reduce incoming damage by '+amount+' until next turn':kind==='iron-defense'?'AC +6; all damage resistance (native resistance becomes immunity) until next turn':kind==='defense-curl'?'AC +4 and normal resistance until next turn':'Speed +'+(effectiveSpeed(recipient)-(recipient.speed.walking??0))+' ft from active effects; AC '+effectiveAC(recipient);

  }else if(support.effect==='advanced'){
   const kind=input.moveId as 'acupressure'|'power-trick'|'work-up';
   if(kind==='acupressure'){
    const face=diceOwner(actor.name,'Acupressure boost',()=>statusFace(s,rng,6,input.manualDamage?.[0]?.[0]));recipient=clearAcupressure(recipient);
    const grantedTemp=face===3&&recipient.temporaryHP<10;
    recipient={...recipient,temporaryHP:grantedTemp?10:recipient.temporaryHP,modifiers:[...(recipient.modifiers??[]),{kind,amount:face,expiresRound:s.turn!.round+10,expiresOnTurn:true,...(grantedTemp?{grantedTemp:true}:{})}]};
    message='Acupressure rolled '+face+': '+['','+1 attack rolls','+2 damage rolls','10 temporary HP','+1 saving throws','+1 critical range','+1 AC'][face];
   }else if(kind==='power-trick'){
    const ability=input.buffChoice as AbilityKey;recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!==kind),{kind,ability,expiresRound:s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true}]};
    message='Swapped base AC and '+ability.toUpperCase()+' score until end of next turn (AC '+effectiveAC(recipient)+')';
   }else{
    recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!==kind),{kind,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};message='Work Up: +2 attack rolls while frenzy is maintained';
   }
  }else if(support.effect==='stat-buff'){
   const kind=input.moveId==='bulk-up'?(input.buffChoice==='attack'?'bulk-up-attack':'bulk-up-ac'):input.moveId as 'hone-claws'|'shell-smash';
   const effects=recipient.modifiers??[],count=effects.filter(m=>m.kind===kind).length,cap=input.moveId==='bulk-up'?5:kind==='hone-claws'?3:1;
   recipient={...recipient,modifiers:kind==='shell-smash'?[...effects.filter(m=>m.kind!==kind),{kind,expiresRound:s.turn!.round+10,expiresOnTurn:true}]:count>=cap?effects:[...effects,{kind,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
   message=kind==='shell-smash'?'Attack and damage +1; AC -1 for 1 minute':kind==='hone-claws'?'Attack and damage +'+Math.min(cap,count+1)+' from Hone Claws':(kind==='bulk-up-attack'?'Attack':'AC')+' +'+Math.min(cap,count+1)+' from Bulk Up';
  }else if(support.effect==='howl'||support.effect==='focus-energy'){
   const kind=support.effect,effects=recipient.modifiers??[],stacks=effects.filter(x=>x.kind===kind).length;
   recipient={...recipient,modifiers:stacks>=5?effects:[...effects,{kind,expiresRound:s.turn!.round+10}]};
   message=recipient.name+(kind==='howl'?' attack bonus +':' critical range bonus +')+Math.min(5,stacks+1)+' (1 minute per stack)';
  }else if(support.effect==='refresh'||support.effect==='purify'){
   const all=support.effect==='purify',removed=[...recipient.volatile.filter(()=>all).map(x=>x.kind),...(recipient.nonvolatile&&(all||['poisoned','paralyzed','burned'].includes(recipient.nonvolatile.kind))?[recipient.nonvolatile.kind]:[])];
   const {nonvolatile,...rest}=recipient;
   recipient={...rest,...(nonvolatile&&!removed.includes(nonvolatile.kind)?{nonvolatile}:{}),volatile:recipient.volatile.filter(x=>!removed.includes(x.kind))};
   if(all&&removed.length)caster={...caster,currentHP:Math.min(caster.maximumHP,caster.currentHP+2*caster.level)};
   message=removed.length?recipient.name+' cured '+removed.join(', ')+(all?'; '+caster.name+' restored '+(caster.currentHP-used.currentHP)+' HP':''):'No applicable condition to cure';
  }
  const state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===recipient.id?recipient:c.id===caster.id?caster:c)},s));
  return freeze({state,save:undefined,attack:undefined,damage:undefined,amount:0,supportMessage:message,outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
 }
 const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,handler?.type??'typeless',input.movePower);const boosted=evaluateAbility({hook:'before-attack',state:s,owner:actor,counterpart:target,moveId:input.moveId,damageType:handler?.type??'typeless'},registry).some(effect=>effect.kind==='double-stab');if((input.moveId==='glare'&&target.modifiers?.some(m=>m.kind==='glare-immunity'))||(input.moveId==='venom-drench'&&target.nonvolatile?.kind==='poisoned')){const venom=input.moveId==='venom-drench';const used={...recordActivity(acting),pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};const updated=venom?{...target,nonvolatile:{...target.nonvolatile!,poisonDamageMultiplier:2}}:target;return freeze({state:freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?used:c.id===target.id?updated:c)},s)),supportMessage:venom?target.name+' now takes double poison damage':target.name+' is immune to further Glare attempts this encounter',attack:undefined,damage:undefined,save:undefined,amount:0,outcome:battleOutcome(s),moveId:input.moveId,actorId:actor.id,targetId:target.id});}
 if(debuffs[input.moveId]||statusSaves[input.moveId]){const effect=statusSaves[input.moveId],ability=effect?.ability??(input.moveId==='sand-attack'||input.moveId==='metal-sound'?'con':input.moveId==='sweet-scent'?'cha':'wis');const saveBonus=getAbilityModifier(effectiveScores(target)[ability])+(defender.savingThrows.includes(ability)?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);const saveSources={advantage:[...concentrationAdvantage(target,'save'),...penaltySources],disadvantage:[...statusDisadvantages(target,'save',ability),...(ability==='wis'&&concentrating(actor,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(target,'save',s)};const save=s.rules.rollMode==='manual'?recordManualD20(saveBonus,input.manualAttack??[],saveSources):diceOwner(target.name,ability.toUpperCase()+' saving throw',()=>rollD20(saveBonus,rng,saveSources,(s.rules.rollMode==='digital'?'digital':'automatic')));const success=save.total>=stats.saveDC;const kind=input.moveId as 'growl'|'leer'|'tail-whip'|'sand-attack'|'charm'|'fake-tears'|'metal-sound'|'sweet-scent'|'mean-look';const effects=target.modifiers??[];const same=(x:NonNullable<typeof target.modifiers>[number])=>x.kind===kind&&(kind!=='charm'||x.sourceId===actor.id);const entry={kind,expiresRound:kind==='sand-attack'?Number.MAX_SAFE_INTEGER:s.turn!.round+10,...(kind==='charm'?{sourceId:actor.id,amount:actor.level>=17?5:actor.level>=10?4:actor.level>=5?3:2}:{})};const specialDebuff=kind==='fake-tears'||kind==='metal-sound';let updated=kind==='mean-look'?{...target,modifiers:success?effects:[...effects.filter(m=>m.kind!=='mean-look'),{kind:'mean-look' as const,expiresRound:s.turn!.round+3}]}:kind==='sweet-scent'?target:specialDebuff?{...target,modifiers:success||protectedBy(target,'mist')?effects:[...effects.filter(x=>x.kind!==kind||x.sourceId!==actor.id),{kind,sourceId:actor.id,expiresRound:s.turn!.round+2}]}:effect?(success?target:inflictStatus(target,effect.kind,actor.id,s,registry)):{...target,modifiers:success||protectedBy(target,'mist')?effects:kind==='charm'?[...effects.filter(x=>!same(x)),entry]:effects.filter(same).length>=5?effects:[...effects,entry]};if(input.moveId==='glare'&&success)updated={...updated,modifiers:[...(updated.modifiers??[]),{kind:'glare-immunity',expiresRound:Number.MAX_SAFE_INTEGER}]};if(input.moveId==='swagger'&&!success&&!target.volatile.some(m=>m.kind==='confused'))updated={...updated,volatile:updated.volatile.map(m=>m.kind==='confused'?{...m,attackBonus:2}:m)};const used={...recordActivity(acting),...(kind==='sweet-scent'&&!success?{modifiers:[...(acting.modifiers??[]).filter(m=>m.kind!=='sweet-scent'||m.targetId!==target.id),{kind:'sweet-scent' as const,targetId:target.id,amount:2,expiresRound:Number.MAX_SAFE_INTEGER}]}:{}),pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};return freeze({state:freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?used:c.id===target.id?updated:c)},s)),...(!success&&kind!=='mean-look'&&(effect?protectedBy(target,'safeguard'):protectedBy(target,'mist'))?{supportMessage:target.name+' failed '+ability.toUpperCase()+' save ('+save.total+' vs DC '+stats.saveDC+'), but '+(effect?'Safeguard prevented the condition':'Mist prevented the stat penalty')}:{}),attack:undefined,damage:undefined,amount:0,outcome:battleOutcome(s),moveId:input.moveId,actorId:actor.id,targetId:target.id,save:{roll:save,dc:stats.saveDC,success,ability}});}
 const saveRule=handler?.save;
 const rollMoveSave=(recipient:PokemonCombatant,source:PokemonCombatant,state:EncounterState,ability:AbilityKey)=>{
  const bonus=getAbilityModifier(effectiveScores(recipient)[ability])+(defender.savingThrows.includes(ability)?getProficiencyBonus(recipient.level)*(concentrating(recipient,'meditate')?2:1):0)+saveBoost(recipient)+(ability==='dex'?coverBonus(cover):0);
  const sources={advantage:[...concentrationAdvantage(recipient,'save'),...penaltySources],disadvantage:[...statusDisadvantages(recipient,'save',ability),...(ability==='wis'&&concentrating(source,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(recipient,'save',state)};
  const roll=diceOwner(recipient.name,ability.toUpperCase()+' saving throw',()=>rollD20(bonus,rng,sources,s.rules.rollMode==='digital'?'digital':'automatic'));
  return {roll,dc:stats.saveDC,success:roll.total>=stats.saveDC,ability};
 };
 const applySaveEffect=(p:PokemonCombatant,state:EncounterState)=>saveRule!.kind==='prone'?knockProne(p):saveRule!.kind==='restrain'?{...p,modifiers:[...(p.modifiers??[]).filter(m=>!(m.kind==='restrain'&&m.sourceId===actor.id&&m.moveId===input.moveId)),{kind:'restrain' as const,sourceId:actor.id,moveId:input.moveId,dc:stats.saveDC,expiresRound:Number.MAX_SAFE_INTEGER,appliedRound:s.turn!.round,lastUseRound:s.turn!.round}]}:(saveRule!.kind==='next-attack-disadvantage'||saveRule!.kind===nextOffensePenalty)?grantTargetNextRoll(p,saveRule!.kind):inflictStatus(p,saveRule!.kind,actor.id,state,registry);
 const echoSources=handler?.repeatDamage==='echoed-voice'
  ?s.combatants.filter(p=>p.kind==='pokemon'&&p.id!==actor.id&&p.deployment==='active'&&p.currentHP>0&&withinField(s,actor,p,handler.range)&&p.modifiers?.some(m=>m.kind==='echoed-voice'))
  :[];
 const echoMultiplier=Math.min(8,Math.max(1,...echoSources.map(p=>2*(p.modifiers?.find(m=>m.kind==='echoed-voice')?.amount??1))));
 const punchHits=handler?.repeatDamage==='power-up-punch'
  ?actor.modifiers?.find(m=>m.kind==='power-up-punch'&&m.targetId===target.id)?.amount??0
  :0;
 const multi=handler?.multi;
 let updatedActor:PokemonCombatant={...recordActivity(acting),helped:false,pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&!struggle&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
 let updatedTarget=target;
 if(handler?.itemEffect==='swap-on-failed-save'){
  const save=rollMoveSave(updatedTarget,updatedActor,s,'dex');
  if(!save.success){
   updatedActor=withHeldItem(updatedActor,target.pokemon.heldItemId);
   updatedTarget=withHeldItem(target,actor.pokemon.heldItemId);
  }
  const state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)},s));
  return freeze({state,save,attack:undefined,damage:undefined,amount:0,supportMessage:save.success?'Held item swap resisted':'Held items exchanged',outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
 }
 if(saveRule?.mode==='damage'&&!continuation){
  const save=rollMoveSave(target,updatedActor,s,saveRule.ability);
  const [count,sides]=handler.dice[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0].split('d').map(Number);
  const stab=stats.stab+(boosted||concentrating(updatedActor,'calm-mind')||concentrating(updatedActor,'tail-glow')||chargeReady(updatedActor,s)?stats.stab:0);
  const damage=diceOwner(actor.name,'Damage roll',()=>resolveDamage({count,sides,modifier:0},stats.modifier+stab+statDamageBonus(updatedActor)+rageDamageBonus(updatedActor),sportEffectiveness(target,handler.type,moveEffectiveness(s,updatedActor,target,handler.type,defender,registry,useForesight)),false,rng,{burned:updatedActor.nonvolatile?.kind==='burned',half:save.success,digital:s.rules.rollMode==='digital'}));
  let amount=Math.floor(damage.amount*environmentMultiplier(s,updatedActor,target,handler.type));
  for(const effect of evaluateAbility({hook:'before-damage',state:s,owner:target,counterpart:updatedActor,moveId:input.moveId,damageType:handler.type,amount},registry))if(effect.kind==='damage-multiplier')amount=Math.floor(amount*effect.multiplier);
  const beforeDefense=amount;amount=moveDamageAfterDefense(target,amount,handler.type,damage.multiplier);
  updatedTarget=concentrationDamage(applyDamage(target,amount,true,s,actor.id),amount,rng,registry,s);
  if(updatedTarget.currentHP>0&&updatedTarget.volatile.some(x=>x.kind==='asleep')&&sleepRecovery(diceOwner(target.name,'Sleep recovery',()=>statusFace(s,rng,20,input.manualSleep))))updatedTarget=recover(updatedTarget,'asleep');
  if(!save.success&&updatedTarget.currentHP>0)updatedTarget=applySaveEffect(updatedTarget,s);
  let state:EncounterState=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)},s));const outcome=battleOutcome(state);
  if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
  return freeze({state,save,attack:undefined,damage:{...damage,amount},amount,afterType:damage.amount,defenseReduction:beforeDefense-amount,outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});
 }
 const guaranteed=handler?.guaranteed||alliedPledgeLanded(s,actor,input.moveId);
 let secondarySave:ReturnType<typeof rollMoveSave>|undefined;
 let total=0,recoilDamage=0,stabUsed=false,rageUsed=false,planned=multi?.kind==='fixed'?multi.count:1;
 const strikes:{attack:ReturnType<typeof resolveAttack>;automatic:boolean;damage?:ReturnType<typeof resolveDamage>;afterType:number;amount:number;defenseReduction:number;hpLost:number;temporaryHpLost:number;critical:boolean}[]=[];
 const controlRolls:{kind:'count'|'continue';value:number;beforeStrike:number}[]=[];
 const abilityEvents:{abilityId:string;roll?:number;amount:number}[]=[];
 const reactiveEvents:string[]=[];
 const attackKind=definition.description.match(/\bmake (?:an? |two |three )?(melee|ranged) attacks?\b/i)?.[1].toLowerCase()
  ?? (definition.range.trim().toLowerCase()==='melee'?'melee':'ranged');
 const damagingAttack=!continuation&&(struggle||!!(handler?.dice.length||handler?.damageFormula==='target-level')&&!['string-shot','spider-web'].includes(input.moveId));
 let shield:ReturnType<typeof beforeAttackRoll>['shield'];
 let retaliated=false,guarded=false;
 for(let i=0;i<planned;i++){
  if(updatedActor.currentHP<=0||updatedTarget.currentHP<=0)break;
  const currentState:EncounterState={...s,combatants:s.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)};
  const bonusDice=handler?.boostDice?boostDamageDice(handler.boostDice,handler.boostDice==='punishment'?updatedTarget:updatedActor,currentState):0;
  const automatic=i>0&&multi?.kind!=='fixed';
  if(!automatic){shield=undefined;retaliated=false;}
  const reactionEffects:string[]=[];
  if(input.selectMoveReaction&&!automatic&&!continuation){
   const beforeRoll={...next,combatants:next.combatants.map(c=>c.id===updatedActor.id?updatedActor:c.id===updatedTarget.id?updatedTarget:c)};
   const reactions=beforeAttackRoll(beforeRoll,updatedActor,updatedTarget,input.selectMoveReaction,i,!guaranteed,damagingAttack,rng);
   next=reactions.state;
   updatedTarget=pokemon(next,updatedTarget.id);
   shield=reactions.shield;
   guarded=guarded||reactions.guarded;
   if(reactions.message)reactiveEvents.push(reactions.message);
   for(const moveId of reactions.effects)reactionEffects.push(registry.getMove(moveId)?.name??moveId);
  }
  const doubled=concentrating(updatedActor,'meditate')||concentrating(updatedActor,'dragon-dance');
  const oneShot=nextAttackSources(updatedActor,updatedTarget);
  const adjustment=(updatedActor.volatile.find(m=>m.kind==='confused')?.attackBonus??0)+oneShot.bonus+((updatedTarget.modifiers??[]).some(x=>x.kind==='fake-tears'||x.kind==='metal-sound')?5:0)+(linkedConcentration(currentState,updatedActor.id,'feather-dance').length? -stats.proficiency:doubled?stats.proficiency:0)+statAttackBonus(updatedActor)+(updatedActor.modifiers??[]).reduce((n,x)=>n+(x.kind==='howl'?1:x.kind==='persistent-attack-penalty'?-(x.amount??1):x.kind==='growl'||x.kind==='sand-attack'||x.kind==='mud-slap'?-1:x.kind==='charm'&&x.sourceId===updatedTarget.id?-(x.amount??2):0),0)+(updatedTarget.modifiers??[]).filter(x=>x.kind==='leer'||x.kind==='tail-whip').length;
  const sources={bonusDice:concentrationRollDice(updatedActor,'attack',currentState),disadvantage:[...oneShot.disadvantage,...penaltySources,...reactionEffects,...(insideSmog(currentState,updatedActor.position)?['Smog']:[]),...(updatedTarget.modifiers?.some(m=>m.kind==='prone')&&!(attackPosition&&updatedTarget.position?battlefieldDistance(attackPosition,updatedTarget.position)<=5:definition.range.trim().toLowerCase()==='melee')?['Prone target at distance']:[]),...(handler?.weatherRoll&&environmentAt(currentState).weather==='sun'?['Harsh sunlight']:[]),...statusDisadvantages(updatedActor,'attack'),...(updatedTarget.dodging&&!statusRestrictions(updatedTarget).incapacitated?['Dodge']:[])],advantage:[...oneShot.advantage,...(updatedTarget.modifiers?.some(m=>m.kind==='prone')&&(attackPosition&&updatedTarget.position?battlefieldDistance(attackPosition,updatedTarget.position)<=5:definition.range.trim().toLowerCase()==='melee')?['Prone target within 5 ft']:[]),...(concentrating(updatedActor,'geomancy')?['Geomancy']:[]),...(handler?.weatherRoll&&environmentAt(currentState).weather==='rain'?['Rain']:[]),...(input.moveId==='feint-attack'?['Feint Attack']:[]),...(stats.ability==='wis'&&concentrating(updatedActor,'nasty-plot')?['Nasty Plot']:[]),...(statusRestrictions(updatedTarget).restrained?['Restrained target']:[]),...(i===0&&actor.helped?['Help']:[])]};
  let attack=automatic?strikes[0].attack:(guaranteed||continuation)?{hit:true,critical:false,ac:Math.max(1,effectiveAC(updatedTarget,currentState)+coverBonus(cover)),roll:{...recordManualD20(0,[10]),rolls:[],selectedIndex:-1}}:resolveAttack(s.rules.rollMode==='manual'?recordManualD20(stats.attackBonus+adjustment,input.manualAttack??[],sources):diceOwner(actor.name,multi?'Strike '+(i+1)+' attack roll':'Attack roll',()=>rollD20(stats.attackBonus+adjustment,rng,sources,s.rules.rollMode==='digital'?'digital':'automatic')),Math.max(1,effectiveAC(updatedTarget,currentState,handler?.ignoreACBoosts)+coverBonus(cover)+(!handler?.ignoreACBoosts&&definition.range.trim().toLowerCase()!=='melee'&&updatedTarget.modifiers?.some(m=>m.kind==='kinesis'&&!m.suppressAC)?2:0)),(handler?.criticalThreshold??20)-Math.min(5,(updatedActor.modifiers??[]).filter(x=>x.kind==='focus-energy').length)-criticalBoost(updatedActor));
  // Aiming is consumed by one actual attack roll on the user's next own turn.
  const aim=!automatic&&!guaranteed&&!continuation&&!input.reaction&&s.initiative[s.turn!.slotIndex]?.combatantIds.includes(updatedActor.id)&&!['fissure','guillotine','horn-drill','sheer-cold'].includes(input.moveId)
   ?updatedActor.modifiers?.find(m=>(m.kind==='mind-reader'||m.kind==='lock-on'&&m.targetId===updatedTarget.id)&&m.expiresRound===s.turn!.round):undefined;
  if(aim){
   const threshold=(handler?.criticalThreshold??20)-Math.min(5,(updatedActor.modifiers??[]).filter(x=>x.kind==='focus-energy').length)-criticalBoost(updatedActor);
   attack={...attack,hit:true,critical:attack.roll.natural>=threshold};
   updatedActor={...updatedActor,modifiers:updatedActor.modifiers?.filter(m=>m!==aim)};
   reactiveEvents.push(definition.name+' guaranteed hit from '+(aim.kind==='lock-on'?'Lock-On':'Mind Reader'));
  }
  if(attack.hit&&input.selectMoveReaction&&!automatic&&!continuation){
   const beforeResult={...next,combatants:next.combatants.map(c=>c.id===updatedActor.id?updatedActor:c.id===updatedTarget.id?updatedTarget:c)};
   const reaction=afterAttackRoll(beforeResult,updatedActor,updatedTarget,input.selectMoveReaction,i,attack,definition.name,damagingAttack&&attackKind==='melee',rng,input.moveId,registry,!!aim);
   next=reaction.state;
   updatedActor=pokemon(next,updatedActor.id);
   updatedTarget=pokemon(next,updatedTarget.id);
   attack=reaction.attack;
   shield=reaction.shield??shield;
   if(reaction.message)reactiveEvents.push(reaction.message);
  }
  const critical=attack.critical&&(!automatic||multi?.kind==='barrage');
  if(!automatic&&!guaranteed&&!continuation){const consumed=consumeNextAttack(updatedActor,updatedTarget);updatedActor=consumed.actor;updatedTarget=consumed.target;}
  const before=updatedTarget;
  let damage:ReturnType<typeof resolveDamage>|undefined,afterType=0,amount=0,defenseReduction=0;
  if(attack.hit){
   if(multi?.kind==='barrage'&&i===0){planned=diceOwner(actor.name,'Projectile count',()=>diceLabel('Barrage d4',()=>rng.nextInt(1,4)));controlRolls.push({kind:'count',value:planned,beforeStrike:1});}
   if(handler?.itemEffect==='swap-on-hit'){
    const item=updatedActor.pokemon.heldItemId;
    updatedActor=withHeldItem(updatedActor,updatedTarget.pokemon.heldItemId);
    updatedTarget=withHeldItem(updatedTarget,item);
   }else if(input.moveId==='spider-web'){
    updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]).filter(m=>m.kind!=='spider-web'||m.sourceId!==actor.id),{kind:'spider-web',sourceId:actor.id,dc:stats.saveDC,expiresRound:s.turn!.round+10}]};
   }else if(input.moveId==='string-shot'){
    if(!protectedBy(updatedTarget,'mist'))updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]),{kind:'string-shot',sourceId:actor.id,amount:stats.saveDC,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
   }else if(struggle)amount=Math.max(0,2+stats.modifier+statDamageBonus(updatedActor));
   else{
    if(handler.damageFormula==='target-level'){
     damage=resolveFixedDamage(updatedTarget.level,sportEffectiveness(updatedTarget,handler.type,moveEffectiveness(currentState,updatedActor,updatedTarget,handler.type,defender,registry,useForesight)),critical);
    }else{
    const tier=actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0;const faster=handler.speedTier&&Math.max(...Object.keys(updatedActor.speed).map(mode=>effectiveSpeed(updatedActor,mode as keyof PokemonCombatant['speed'],currentState)))>Math.max(...Object.keys(updatedTarget.speed).map(mode=>effectiveSpeed(updatedTarget,mode as keyof PokemonCombatant['speed'],currentState)));
    const [count,sides]=(bonusContinuation?handler.repeat!:handler.dice[Math.min(3,tier+(faster?1:0))]).split('d').map(Number);
    const conditional=conditionalDamage(handler.conditional,updatedActor,updatedTarget);if(faster&&tier===3)conditional.dice*=2;if(handler.largeTargetDice&&['large','huge','gargantuan'].includes(defender.size))conditional.dice*=2;if(handler.stockpile)conditional.dice*=updatedActor.modifiers?.filter(m=>m.kind==='stockpile').length??0;
    if(handler.damageHistory&&damageHistoryApplies(currentState,updatedActor,updatedTarget,handler.damageHistory)){
     if(handler.damageHistory==='since-last-turn')conditional.total*=2;
     else conditional.dice*=2;
    }
    const chain=updatedActor.modifiers?.find(m=>m.kind==='damage-chain'&&m.moveId===input.moveId&&m.expiresRound===s.turn!.round+1);if(handler.chain&&!input.reaction&&chain)conditional.dice*=chain.amount??1;
    const sizes=['tiny','small','medium','large','huge','gargantuan'];const sizeBonus=handler.sizeBonus?Math.max(0,sizes.indexOf(species.size)-sizes.indexOf(defender.size))*stats.modifier:0;
    const moveBonus=handler.damageFormula==='user-level-dice'?updatedActor.level:!handler?.noMoveBonus&&(!multi||multi.moveBonus&&(multi.kind==='fixed'||i===0))?stats.modifier:0;
    const stab=!stabUsed?stats.stab+(boosted||concentrating(updatedActor,'calm-mind')||concentrating(updatedActor,'tail-glow')||chargeReady(updatedActor,currentState)?stats.stab:0):0;stabUsed=true;
    damage=diceOwner(actor.name,multi?'Strike '+(i+1)+' damage roll':'Damage roll',()=>resolveDamage({count:(count+Math.min(count,punchHits)+bonusDice)*conditional.dice*echoMultiplier,sides,modifier:0},bonusContinuation?0:moveBonus*conditional.move+sizeBonus+stab+statDamageBonus(updatedActor)+(rageUsed?0:rageDamageBonus(updatedActor))+(input.moveId==='charge-beam'&&attack.roll.natural>=10?stats.proficiency:0),sportEffectiveness(updatedTarget,handler.type,moveEffectiveness(currentState,updatedActor,updatedTarget,handler.type,defender,registry,useForesight)),critical,rng,{preTypeMultiplier:conditional.total,burned:updatedActor.nonvolatile?.kind==='burned',manual:s.rules.rollMode==='manual'?input.manualDamage??[]:undefined,digital:s.rules.rollMode==='digital'}));
    rageUsed=true;
    }
    afterType=damage.amount;amount=Math.floor(damage.amount*environmentMultiplier(currentState,updatedActor,updatedTarget,handler.type));
    for(const effect of evaluateAbility({hook:'before-damage',state:currentState,owner:updatedTarget,counterpart:updatedActor,moveId:input.moveId,damageType:handler.type,amount},registry))if(effect.kind==='damage-multiplier')amount=Math.floor(amount*effect.multiplier);
    if(amount!==damage.amount)damage=Object.freeze({...damage,amount});
   }
   const beforeDefense=amount;amount=handler?.ignoreDefense?amount:guarded?0:moveDamageAfterDefense(updatedTarget,amount,handler?.type??'typeless',damage?.multiplier??1);defenseReduction=beforeDefense-amount;if(handler?.nonlethal)amount=Math.min(amount,updatedTarget.temporaryHP+Math.max(0,updatedTarget.currentHP-1));
   if(handler?.ignoreDefense&&(guarded||kingsShieldActive(updatedTarget)))reactiveEvents.push(definition.name+' ignored damage prevention');
   if(shield&&handler?.ignoreDefense)reactiveEvents.push(definition.name+' ignored '+shield+' damage prevention');
   if(shield&&!handler?.ignoreDefense){
    const prevented=amount;
    defenseReduction+=prevented;
    amount=0;
    if(prevented>0&&attackKind==='melee'&&!retaliated){
     retaliated=true;
     const shieldState={...next,combatants:next.combatants.map(c=>c.id===updatedTarget.id?updatedTarget:c.id===updatedActor.id?updatedActor:c)};
     if(shield==='baneful-bunker'){
      const poisoned=inflictStatus(updatedActor,'poisoned',updatedTarget.id,shieldState,registry);
      if(poisoned!==updatedActor)reactiveEvents.push(updatedActor.name+' was poisoned by Baneful Bunker');
      updatedActor=poisoned;
     }else{
      const multiplier=moveEffectiveness(shieldState,updatedTarget,updatedActor,'grass',species,registry,false);
      let retaliation=Math.floor(getProficiencyBonus(updatedTarget.level)*multiplier*environmentMultiplier(shieldState,updatedTarget,updatedActor,'grass'));
      for(const effect of evaluateAbility({hook:'before-damage',state:shieldState,owner:updatedActor,counterpart:updatedTarget,moveId:shield,damageType:'grass',amount:retaliation},registry))if(effect.kind==='damage-multiplier')retaliation=Math.floor(retaliation*effect.multiplier);
      retaliation=moveDamageAfterDefense(updatedActor,retaliation,'grass',multiplier);
      updatedActor=concentrationDamage(applyDamage(updatedActor,retaliation,true,shieldState,updatedTarget.id),retaliation,rng,registry,shieldState);
      reactiveEvents.push(updatedActor.name+' took '+retaliation+' Grass damage from Spiky Shield');
     }
    }
   }else if(input.selectMoveReaction&&amount>0&&!continuation){
    const beforeDamage={...next,combatants:next.combatants.map(c=>c.id===updatedActor.id?updatedActor:c.id===updatedTarget.id?updatedTarget:c)};
    const reactions=beforeAttackDamage(beforeDamage,updatedActor,updatedTarget,input.selectMoveReaction,i,attackKind==='melee'?'melee':'ranged',amount,rng,handler?.ignoreDefense);
    next=reactions.state;
    updatedTarget=pokemon(next,updatedTarget.id);
    if(reactions.message)reactiveEvents.push(reactions.message);
    defenseReduction+=amount-reactions.amount;
    amount=reactions.amount;
   }
   if(damage&&amount!==damage.amount)damage=Object.freeze({...damage,amount});
   updatedTarget=concentrationDamage(applyDamage(updatedTarget,amount,true,currentState,updatedActor.id),amount,rng,registry,currentState);
   if(handler?.recoil){const recoil=Math.floor(amount*handler.recoil);recoilDamage+=recoil;updatedActor=concentrationDamage(applyDamage(updatedActor,recoil,true,currentState),recoil,rng,registry,{...currentState,combatants:currentState.combatants.map(c=>c.id===updatedTarget.id?updatedTarget:c)});}
   if(handler?.drain){const dealt=before.currentHP-updatedTarget.currentHP+before.temporaryHP-updatedTarget.temporaryHP;updatedActor={...updatedActor,currentHP:Math.min(updatedActor.maximumHP,updatedActor.currentHP+Math.floor(dealt*(typeof handler.drain==='number'?handler.drain:0.5)))};}
  }
  if(attack.hit&&updatedTarget.pokemon.heldItemId){
   const item=updatedTarget.pokemon.heldItemId;
   if(handler?.itemEffect==='remove')updatedTarget=withHeldItem(updatedTarget,undefined);
   if(!updatedActor.pokemon.heldItemId&&(handler?.itemEffect==='steal'||handler?.itemEffect==='steal-on-failed-save')){
    if(handler.itemEffect==='steal-on-failed-save')secondarySave=rollMoveSave(updatedTarget,updatedActor,currentState,'dex');
    if(!secondarySave?.success){
     updatedActor=withHeldItem(updatedActor,item);
     updatedTarget=withHeldItem(updatedTarget,undefined);
    }
   }
  }
  if(attack.hit&&handler?.push&&input.buffChoice!=='no-push'&&updatedTarget.currentHP>0)updatedTarget=pushAway(currentState,attackPosition,updatedTarget,handler.push);
  if(!attack.hit&&handler?.missDamage){recoilDamage+=handler.missDamage;updatedActor=concentrationDamage(applyDamage(updatedActor,handler.missDamage,true,currentState),handler.missDamage,rng,registry,currentState);}
  if(handler?.trap&&attack.hit&&!continuation&&updatedTarget.currentHP>0){const kind=handler.trap;updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]).filter(m=>!(m.kind===kind&&m.sourceId===actor.id&&m.moveId===input.moveId)),{kind,sourceId:actor.id,moveId:input.moveId,dc:stats.saveDC,appliedRound:s.turn!.round,lastUseRound:s.turn!.round,...(kind==='grapple'?{reach:meleeReach}:{}),expiresRound:handler.rounds?s.turn!.round+handler.rounds:Number.MAX_SAFE_INTEGER}]};}
  if(continuation&&repeatEffect)updatedTarget={...updatedTarget,modifiers:updatedTarget.modifiers?.map(m=>m===repeatEffect||m.kind===repeatEffect.kind&&m.sourceId===actor.id&&m.moveId===input.moveId?{...m,lastUseRound:s.turn!.round}:m)};
  if(handler?.mudPenalty&&attack.hit&&updatedTarget.currentHP>0&&!protectedBy(updatedTarget,'mist')&&(updatedTarget.modifiers??[]).filter(m=>m.kind==='mud-slap').length<5)updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]),{kind:'mud-slap',expiresRound:Number.MAX_SAFE_INTEGER}]};
  if(handler?.proneThreshold&&attack.hit&&attack.roll.natural>=handler.proneThreshold&&updatedTarget.currentHP>0)updatedTarget=knockProne(updatedTarget);
  if(handler?.randomStatus&&attack.hit&&attack.roll.natural>=15&&updatedTarget.currentHP>0){const face=diceOwner(actor.name,'Secret Power effect',()=>diceLabel('Secret Power d6',()=>rng.nextInt(1,6)));const effects=['poisoned','burned','confused','frozen','paralyzed','asleep'] as const;updatedTarget=inflictStatus(updatedTarget,effects[face-1],actor.id,currentState,registry);}
  if(handler?.allScoreBoost&&attack.hit&&attack.roll.natural>=19&&(updatedActor.modifiers??[]).filter(m=>m.kind==='all-score-boost').length<5)updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]),{kind:'all-score-boost',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};
  if(handler?.permanentPenalty&&attack.hit&&attack.roll.natural>=handler.permanentPenalty.threshold&&updatedTarget.currentHP>0&&!protectedBy(updatedTarget,'mist')){const kind=handler.permanentPenalty.kind==='ac'?'persistent-ac-penalty' as const:'persistent-attack-penalty' as const;const mods=updatedTarget.modifiers??[];const amount=mods.filter(m=>m.kind===kind).reduce((n,m)=>n+(m.amount??1),0);if(amount<5)updatedTarget={...updatedTarget,modifiers:[...mods,{kind,amount:1,moveId:input.moveId,expiresRound:Number.MAX_SAFE_INTEGER,...(['liquidation','shadow-bone','rock-smash'].includes(input.moveId)?{expiresOnTurn:true}:{})}]};}
  if(saveRule?.mode==='on-hit'&&attack.hit&&updatedTarget.currentHP>0){secondarySave=rollMoveSave(updatedTarget,updatedActor,currentState,saveRule.ability);if(!secondarySave.success)updatedTarget=applySaveEffect(updatedTarget,currentState);}
  if(handler?.nextRoll&&!automatic&&attack.hit&&attack.roll.natural>=(handler.nextThreshold??20)){if(handler.nextRoll==='next-attack-bonus'||handler.nextRoll==='next-attack-advantage')updatedActor=grantNextRoll(updatedActor,handler.nextRoll);else if(updatedTarget.currentHP>0)updatedTarget=grantTargetNextRoll(updatedTarget,handler.nextRoll);}
  if(handler?.status&&!automatic&&(!handler.beforeTurnOnly||s.initiative.findIndex(slot=>slot.combatantIds.includes(target.id))>s.turn!.slotIndex)&&(attack.hit||handler.status.onMiss)&&attack.roll.natural>=(actor.level>=17?handler.status.threshold17??handler.status.threshold:handler.status.threshold)&&updatedTarget.currentHP>0){updatedTarget=inflictStatus(updatedTarget,handler.status.kind,actor.id,currentState,registry);if(handler.status.secondary)updatedTarget=inflictStatus(updatedTarget,handler.status.secondary,actor.id,currentState,registry);}
  if(handler?.wakeTarget&&attack.hit&&before.volatile.some(x=>x.kind==='asleep'))updatedTarget=recover(updatedTarget,'asleep');
  if(handler?.itemEffect!=='swap-on-hit'&&!['string-shot','spider-web'].includes(input.moveId)&&(!handler?.randomStatus||before.volatile.some(x=>x.kind==='asleep'))&&(!multi||attack.hit&&amount>0)&&updatedTarget.currentHP>0&&updatedTarget.volatile.some(x=>x.kind==='asleep')&&sleepRecovery(diceOwner(target.name,'Sleep recovery',()=>statusFace(s,rng,20,input.manualSleep))))updatedTarget=recover(updatedTarget,'asleep');
  if(attack.hit&&!['string-shot','spider-web'].includes(input.moveId)){
   // Acid Armor triggers from the shield present at the instant of a melee hit.
   if(concentrating(before,'acid-armor')&&definition.range.trim().toLowerCase()==='melee'&&updatedActor.currentHP>0){
    const dc=concentration(before)!.dc!;
    let reactiveState:EncounterState={...next,combatants:next.combatants.map(c=>c.id===updatedTarget.id?updatedTarget:c.id===updatedActor.id?updatedActor:c)};
    let avoided=false;
    if(input.selectMoveReaction){
     const reaction=beforeMoveEffect(reactiveState,before,updatedActor,input.selectMoveReaction,'Acid Armor',rng,'retaliation:'+i);
     next=reactiveState=reaction.state;
     updatedActor=pokemon(next,updatedActor.id);
     avoided=reaction.avoided;
    }
    const bonus=getAbilityModifier(effectiveScores(updatedActor).con)+(species.savingThrows.includes('con')?getProficiencyBonus(updatedActor.level)*(concentrating(updatedActor,'meditate')?2:1):0)+saveBoost(updatedActor);
    const save=avoided?undefined:diceOwner(updatedActor.name,'Acid Armor CON save vs DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(updatedActor,'save'),disadvantage:statusDisadvantages(updatedActor,'save','con'),bonusDice:concentrationRollDice(updatedActor,'save',reactiveState)},'digital'));
    let acidAmount=0;
    if(save&&save.total<dc){
     const mult=typeMultiplier('poison',species);
     const acid=diceOwner(before.name,'Acid Armor retaliation',()=>resolveDamage({count:before.level>=10?2:1,sides:6,modifier:0},0,mult,false,rng,{digital:true}));
     acidAmount=Math.floor(acid.amount*environmentMultiplier(reactiveState,before,updatedActor,'poison'));
     for(const effect of evaluateAbility({hook:'before-damage',state:reactiveState,owner:updatedActor,counterpart:before,damageType:'poison',amount:acidAmount},registry))if(effect.kind==='damage-multiplier')acidAmount=Math.floor(acidAmount*effect.multiplier);
     acidAmount=moveDamageAfterDefense(updatedActor,acidAmount,'poison',mult);
     updatedActor=concentrationDamage(applyDamage(updatedActor,acidAmount,true,reactiveState,before.id),acidAmount,rng,registry,reactiveState);
    }
    if(save)reactiveEvents.push(before.name+' Acid Armor: '+updatedActor.name+' CON '+save.total+' vs DC '+dc+(save.total>=dc?' resisted':', '+acidAmount+' poison damage'));
   }
   for(const effect of evaluateAbility({hook:'after-damage',state:currentState,owner:before,counterpart:updatedActor,moveId:input.moveId,amount,melee:definition.range.trim().toLowerCase()==='melee',knockedOut:updatedTarget.currentHP===0},registry)){
    if(effect.kind!=='retaliation'||(effect.optional&&input.declineAbility))continue;
    const roll=effect.roll?diceOwner(target.name,'Ability retaliation',()=>statusFace(s,rng,4,input.manualAbility)):undefined;
    const retaliationMultiplier=sportEffectiveness(updatedActor,effect.damageType,typeMultiplier(effect.damageType,species));
    let retaliationAmount=roll===undefined||roll===4?Math.floor(effect.amount*retaliationMultiplier):0;
    for(const passive of evaluateAbility({hook:'before-damage',state:currentState,owner:updatedActor,counterpart:before,damageType:effect.damageType,amount:retaliationAmount},registry))if(passive.kind==='damage-multiplier')retaliationAmount=Math.floor(retaliationAmount*passive.multiplier);
    retaliationAmount=damageAfterDefense(updatedActor,retaliationAmount,effect.damageType,retaliationMultiplier);updatedActor=concentrationDamage(applyDamage(updatedActor,retaliationAmount,true,currentState,before.id),retaliationAmount,rng,registry,{...currentState,combatants:currentState.combatants.map(c=>c.id===updatedTarget.id?updatedTarget:c)});abilityEvents.push({abilityId:target.pokemon.abilityId!,roll,amount:retaliationAmount});
   }
  }
  total+=amount;
  strikes.push({attack,automatic,damage,afterType,amount,defenseReduction,hpLost:before.currentHP-updatedTarget.currentHP,temporaryHpLost:before.temporaryHP-updatedTarget.temporaryHP,critical});
  if(updatedActor.currentHP<=0||updatedTarget.currentHP<=0)break;
  if(multi?.kind==='chain'&&attack.hit&&i<4){const value=diceOwner(actor.name,'Continue combo',()=>diceLabel('Continue on 3 or 4 (d4)',()=>rng.nextInt(1,4)));controlRolls.push({kind:'continue',value,beforeStrike:i+2});if(value>=3)planned++;}
  if(!attack.hit&&(multi?.kind==='fixed'&&multi.stopOnMiss||multi?.kind==='barrage'||multi?.kind==='chain'))break;
 }
 if(handler?.recharge)updatedActor=startRecharge(updatedActor,handler.recharge,input.moveId,s.turn!.round);
 const {attack,damage,afterType}=strikes[0];const amount=total;if(handler?.stockpile)updatedActor={...updatedActor,modifiers:updatedActor.modifiers?.filter(m=>m.kind!=='stockpile')};
 if(handler?.chain||updatedActor.modifiers?.some(m=>m.kind==='damage-chain')){const old=updatedActor.modifiers?.find(m=>m.kind==='damage-chain'&&m.moveId===input.moveId&&m.expiresRound===s.turn!.round+1);const used=old?.amount??1;const valid=handler?.chain&&!input.reaction&&attack.hit&&(input.moveId!=='rollout'||amount>0&&effectiveSpeed(updatedActor,'walking',s)>0);updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]).filter(m=>m.kind!=='damage-chain'),...(valid&&handler?.chain?[{kind:'damage-chain' as const,moveId:input.moveId,amount:input.moveId==='rollout'&&used===handler.chain?1:Math.min(handler.chain,used*2),expiresRound:s.turn!.round+2,expiresOnTurn:true}]:[])]};}
 if(handler?.repeatDamage){
  const kind=handler.repeatDamage;
  const modifiers=(updatedActor.modifiers??[]).filter(m=>m.kind!==kind);
  if(attack.hit)modifiers.push(kind==='echoed-voice'
   ?{kind,amount:echoMultiplier,expiresRound:s.turn!.round+1,expiresOnTurn:true}
   :{kind,targetId:target.id,amount:Math.min(4,punchHits+1),expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true});
  updatedActor={...updatedActor,modifiers};
  if(kind==='echoed-voice'&&!attack.hit){
   const ids=new Set(echoSources.map(source=>source.id));
   const reset=<T extends Combatant>(p:T):T=>ids.has(p.id)?{...p,modifiers:p.modifiers?.filter(m=>m.kind!==kind)}:p;
   updatedTarget=reset(updatedTarget);
   next={...next,combatants:next.combatants.map(reset)};
  }
 }
 if(input.moveId==='fire-spin'){updatedActor=stopConcentration(updatedActor);if(attack.hit&&updatedTarget.currentHP>0)updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]),{kind:'fire-spin',targetId:target.id,amount:3,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};}
 if(handler?.selfEffect){const kind=handler.selfEffect;updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]).filter(m=>m.kind!==kind),{kind,expiresRound:kind==='v-create'?s.turn!.round+1:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};}
 if(strikes.length)updatedActor=recordAttackResult(updatedActor,input.moveId,s.turn!.round,strikes.some(strike=>strike.attack.hit));
 let state:EncounterState=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),...(reactiveEvents.length?{concentrationEvents:[...(next.concentrationEvents??[]),...reactiveEvents]}:{}),combatants:next.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)},s));const outcome=battleOutcome(state);if(completeOnOutcome&&outcome.finished){const completed=completeEncounter(state,state.version);state=freeze({...completed,version:v+1});}return freeze({state,save:undefined,...(secondarySave?{secondarySave}:{}),...(guaranteed||continuation?{automaticHit:true}:{}),attack,damage,amount,afterType,abilityEvents,...(recoilDamage?{recoilDamage}:{}),...(input.moveId==='string-shot'&&attack.hit&&protectedBy(target,'mist')?{effectPrevented:'Mist prevented the speed reduction'}:{}),...(quickPath.length?{quickMovement:quickPath.length*5}:{}),defenseReduction:strikes.reduce((n,h)=>n+h.defenseReduction,0),...(multi?{multiHit:{strikes,controlRolls}}:{}),outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});
}
/** Public and reaction entry: direct physical multi-hit callers use one ordered die sequence. */
function executeBattleMove(s:EncounterState,v:number,registry:GameDataRegistry,input:BattleMoveInput,completeOnOutcome=true){
 if(input.manualSequence!==undefined){
  if(s.rules.rollMode!=='manual'||input.manualAttack||input.manualDamage||input.manualConfusion!==undefined||input.manualSleep!==undefined||input.manualAbility!==undefined||input.manualSequence.includes(null))throw new Error('Invalid multi-hit physical dice sequence');
  const {manualSequence,...rest}=input;
  const {result}=withDice(manualSequence,true,()=>executeBattleMoveCore({...s,rules:{...s.rules,rollMode:'digital'}},v,registry,rest,completeOnOutcome));
  return freeze({...result,state:{...result.state,rules:s.rules}});
 }
 if(s.rules.rollMode==='manual'&&(handlers[input.moveId]?.save||handlers[input.moveId]?.itemEffect==='steal-on-failed-save'||handlers[input.moveId]?.itemEffect==='swap-on-failed-save'))throw Error('Saving throw damage move requires ordered manualSequence');
 if(s.rules.rollMode==='manual'&&handlers[input.moveId]?.multi)throw new Error('Multi-hit move requires ordered manualSequence');
 return executeBattleMoveCore(s,v,registry,input,completeOnOutcome);
}
/** Escape one caster's String Shot stacks (highest stored DC first). */
function knockProne(p:PokemonCombatant):PokemonCombatant{return p.modifiers?.some(m=>m.kind==='prone')?p:{...p,modifiers:[...(p.modifiers??[]),{kind:'prone',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};}
export function standCost(s:EncounterState,p:Combatant){return Math.ceil(effectiveSpeed(p,'walking',s)/2);}
export function standFromProne(s:EncounterState,id:string){
 const p=pokemon(s,id);if(!p.modifiers?.some(m=>m.kind==='prone'))throw Error('Not prone');
 if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Cannot stand while incapacitated');
 const cost=standCost(s,p);if(cost<=0)throw Error('Cannot stand with zero speed');
 const next=spendMovement(s,s.version,id,cost);
 return {state:{...next,combatants:next.combatants.map(c=>c.id===id?{...p,modifiers:p.modifiers!.filter(m=>m.kind!=='prone')}:c)},message:p.name+' stood up ('+cost+' ft movement)'};
}
export function clearMud(s:EncounterState,id:string){
 const p=pokemon(s,id);if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Action unavailable');
 if(!p.modifiers?.some(m=>m.kind==='mud-slap'))throw Error('No mud to clear');
 const next=spendTurnResource(s,s.version,id,'action');
 return {state:{...next,combatants:next.combatants.map(c=>c.id===id?{...p,modifiers:p.modifiers!.filter(m=>m.kind!=='mud-slap')}:c)},message:p.name+' cleared mud'};
}
export function escapeWeb(s:EncounterState,registry:GameDataRegistry,id:string){
 const p=pokemon(s,id);if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Action unavailable');
 const webs=(p.modifiers??[]).filter(m=>m.kind==='spider-web').sort((a,b)=>(b.dc??0)-(a.dc??0));
 if(!webs.length)throw Error('No web to escape');
 const next=spendTurnResource(s,s.version,id,'action'),rng=restoreRandom(s.rngState),species=registry.getSpecies(p.pokemon.speciesId);
 if(!species)throw Error('Unknown species');
 const dc=webs[0].dc!,bonus=getAbilityModifier(effectiveScores(p).str)+(species.savingThrows.includes('str')?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
 const roll=diceOwner(p.name,'Spider Web escape (STR save)',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:statusDisadvantages(p,'save','str'),bonusDice:concentrationRollDice(p,'save',s)},'digital'));
 const success=roll.total>=dc;
 const freed=success?{...p,modifiers:p.modifiers!.filter(m=>m!==webs[0])}:p;
 return {state:reconcileMovement({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===id?freed:c)},s),message:p.name+' Spider Web escape: STR '+roll.total+' vs DC '+dc+' - '+(success?'freed':'failed')};
}
export function escapeStringShot(s:EncounterState,registry:GameDataRegistry,id:string){
 const p=pokemon(s,id);if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Action unavailable');
 const strings=(p.modifiers??[]).filter(m=>m.kind==='string-shot').sort((a,b)=>(b.amount??0)-(a.amount??0)||String(a.sourceId).localeCompare(String(b.sourceId)));
 if(!strings.length)throw Error('No String Shot to escape');
 const next=spendTurnResource(s,s.version,id,'action'),rng=restoreRandom(s.rngState),species=registry.getSpecies(p.pokemon.speciesId);
 if(!species)throw Error('Unknown species');
 const dc=strings[0].amount!,bonus=getAbilityModifier(effectiveScores(p).str)+(species.savingThrows.includes('str')?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
 const roll=diceOwner(p.name,'String Shot escape (STR save)',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:statusDisadvantages(p,'save','str'),bonusDice:concentrationRollDice(p,'save',s)},s.rules.rollMode==='automatic'?'automatic':'digital'));
 const success=roll.total>=dc;
 const freed=success?{...p,modifiers:p.modifiers!.filter(m=>m.kind!=='string-shot'||m.sourceId!==strings[0].sourceId)}:p;

 return {state:reconcileMovement({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===id?freed:c)},s),message:p.name+' String Shot escape: STR '+roll.total+' vs DC '+dc+' - '+(success?'freed from strings':'failed')};
}

export function advanceBattleTurn(s:EncounterState,v:number,actorId:string,manual:Readonly<Record<string,StatusTurnRolls>>={},registry?:GameDataRegistry,select?:SelectMoveReaction){active(s,v);const slot=s.initiative[s.turn!.slotIndex];if(!slot.combatantIds.includes(actorId))throw new Error('Wrong turn');if(battleOutcome(s).finished)return completeEncounter(s,v);if(s.combatants.some(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP===0&&faintedReplacementOptions(s,c.id).length>0))throw new Error('Manual resolution required: fainted Pokémon replacement');
 const statusIds=slot.combatantIds.filter(id=>!s.turn!.releasedIds?.includes(id));
 let state:EncounterState=resolveBattleTurnEnd(s,statusIds,manual,registry);if(battleOutcome(state).finished)return completeEncounter(state,v);state=endTurn(state,v,actorId);const ids=state.initiative[state.turn!.slotIndex].combatantIds;state=freeze({...state,combatants:state.combatants.map(c=>({...c,dodging:ids.includes(c.id)?false:c.dodging,modifiers:c.modifiers?.filter(x=>x.expiresOnTurn||x.expiresRound>state.turn!.round)}))});return initializeBattleTurn(state,manual,registry,select);}
/** Concentration is checked per damage instance; no save is needed when unconscious. */
function concentrationDamage(p:PokemonCombatant,amount:number,rng:ReturnType<typeof restoreRandom>,registry:GameDataRegistry,s?:EncounterState):PokemonCombatant{
 if(!concentration(p))return p;
 if(p.currentHP<=0||statusRestrictions(p).incapacitated)return stopConcentration(p);
 if(amount<=0)return p;
 const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw Error('Unknown species');
 const dc=Math.max(10,Math.floor(amount/2)),bonus=getAbilityModifier(effectiveScores(p).con)+(species.savingThrows.includes('con')?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
 const roll=diceOwner(p.name,'Concentration CON save vs DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:statusDisadvantages(p,'save','con'),bonusDice:concentrationRollDice(p,'save',s)},'digital'));
 return roll.total>=dc?p:stopConcentration(p);
}
function concentrationTickDamage(before:EncounterState,after:EncounterState,registry?:GameDataRegistry):EncounterState{
 if(!registry)return normalizeConcentration(after,before);
 const rng=restoreRandom(after.rngState);
 const combatants=after.combatants.map(c=>{const old=before.combatants.find(x=>x.id===c.id);return c.kind==='pokemon'&&old?concentrationDamage(c,Math.max(0,old.currentHP-c.currentHP)+Math.max(0,old.temporaryHP-c.temporaryHP),rng,registry,after):c});
 return normalizeConcentration({...after,combatants,rngState:rng.snapshot()},before);
}
function uproarTurn(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry,select?:SelectMoveReaction):EncounterState{
 if(!registry)return s;
 let state=wakeUproar(s);const rng=restoreRandom(state.rngState),sources=state.combatants.filter(c=>c.kind==='pokemon'&&concentrating(c,'uproar')).map(c=>c.id);
 for(const id of ids)for(const sourceId of sources){
  if(id===sourceId)continue;
  const owner=state.combatants.find(c=>c.id===sourceId);let target=state.combatants.find(c=>c.id===id);
  if(owner?.kind!=='pokemon'||target?.kind!=='pokemon'||target.deployment!=='active'||target.currentHP<=0||!withinUproar(state,owner,target))continue;
  if(select){
   const reaction=beforeMoveEffect(state,owner,target,select,'Uproar',rng,'turn-start');
   state=reaction.state;
   if(reaction.avoided)continue;
   target=pokemon(state,id);
  }
  const effect=concentration(owner)!,species=registry.getSpecies(target.pokemon.speciesId);if(!species)throw Error('Unknown species');
  const dc=effect.dc!,bonus=getAbilityModifier(effectiveScores(target).con)+(species.savingThrows.includes('con')?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
  const save=diceOwner(target.name,'Uproar CON save vs DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(target,'save'),disadvantage:statusDisadvantages(target,'save','con'),bonusDice:concentrationRollDice(target,'save',state)},'digital'));
  if(save.total>=dc){state={...state,concentrationEvents:[...(state.concentrationEvents??[]),target.name+' resisted Uproar (CON '+save.total+' vs DC '+dc+')']};continue;}
  const [count,sides]=['2d8','2d10','3d10','4d12'][owner.level>=17?3:owner.level>=10?2:owner.level>=5?1:0].split('d').map(Number);
  const mult=moveEffectiveness(state,owner,target,'normal',species,registry,!!effect.ignoreTypeImmunity);
  const damage=diceOwner(owner.name,'Uproar damage to '+target.name,()=>resolveDamage({count,sides,modifier:0},effect.amount??0,mult,false,rng,{burned:owner.nonvolatile?.kind==='burned',digital:true}));
  let amount=Math.floor(damage.amount*environmentMultiplier(state,owner,target,'normal'));
  for(const e of evaluateAbility({hook:'before-damage',state,owner:target,counterpart:owner,moveId:'uproar',damageType:'normal',amount},registry))if(e.kind==='damage-multiplier')amount=Math.floor(amount*e.multiplier);
  amount=moveDamageAfterDefense(target,amount,'normal',mult);
  const hurt=concentrationDamage(applyDamage(target,amount,true,state,owner.id),amount,rng,registry,state);
  state=normalizeConcentration({...state,combatants:state.combatants.map(c=>c.id===id?hurt:c),concentrationEvents:[...(state.concentrationEvents??[]),owner.name+' Uproar: '+target.name+' failed CON save '+save.total+' vs DC '+dc+', '+amount+' damage']},state);
 }
 return {...state,rngState:rng.snapshot()};
}

function tickStatus(state:EncounterState,ids:readonly string[],kind:NonvolatileStatus):EncounterState{return freeze({...state,combatants:state.combatants.map(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&ids.includes(c.id)&&c.nonvolatile?.kind===kind?applyDamage(c,getProficiencyBonus(c.level)*(kind==='poisoned'?(c.nonvolatile.poisonDamageMultiplier??1):1),false,state,c.nonvolatile.sourceId):c)});}
/** Shared status and terrain effects. The caller owns initiative and terminal resolution. */
function recurringMoveTurnEnd(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry)return s;
 const rng=restoreRandom(s.rngState);let state=s;const events=[...(s.concentrationEvents??[])];
 const set=(p:PokemonCombatant)=>{state={...state,combatants:state.combatants.map(c=>c.id===p.id?p:c)};};
 for(const id of ids){
  let p=state.combatants.find(c=>c.id===id);if(p?.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0)continue;
  for(const owner of state.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&concentrating(c,'fire-spin')&&concentration(c)?.targetId===id)){
   if(p.currentHP<=0)break;
   const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw Error('Unknown species');
   const mult=sportEffectiveness(p,'fire',moveEffectiveness(state,owner,p,'fire',species,registry,false)),roll=diceOwner(owner.name,'Fire Spin recurring damage',()=>resolveDamage({count:1,sides:6,modifier:0},0,mult,false,rng,{digital:true}));
   let amount=Math.floor(roll.amount*environmentMultiplier(state,owner,p,'fire'));
   for(const effect of evaluateAbility({hook:'before-damage',state,owner:p,counterpart:owner,moveId:'fire-spin',damageType:'fire',amount},registry))if(effect.kind==='damage-multiplier')amount=Math.floor(amount*effect.multiplier);
   amount=moveDamageAfterDefense(p,amount,'fire',mult);p=concentrationDamage(applyDamage(p,amount,true,state,owner.id),amount,rng,registry,state);set(p);
   if(owner.kind==='pokemon'){const left=(concentration(owner)?.amount??1)-1;set(left<=0||p.currentHP<=0?stopConcentration(owner):{...owner,modifiers:owner.modifiers!.map(m=>m.kind==='fire-spin'?{...m,amount:left}:m)});}
   events.push(owner.name+' Fire Spin: '+amount+' damage to '+p.name);
  }
  const ingrain=p.modifiers?.find(m=>m.kind==='ingrain');
  if(ingrain&&p.currentHP>0){
   const dice=['1d6','1d10','2d8','5d4'][p.level>=17?3:p.level>=10?2:p.level>=5?1:0];const [count,sides]=dice.split('d').map(Number);
   const heal=diceOwner(p.name,'Ingrain healing',()=>rollDice({count,sides,modifier:ingrain.dc??0},rng,'digital'));const hp=Math.min(p.maximumHP,p.currentHP+Math.max(0,heal.total));events.push(p.name+' Ingrain restored '+(hp-p.currentHP)+' HP');
   const left=(ingrain.amount??1)-1;set({...p,currentHP:hp,modifiers:p.modifiers!.flatMap(m=>m.kind!=='ingrain'?[m]:left>0?[{...m,amount:left}]:[])});
  }
 }
 return normalizeConcentration({...state,rngState:rng.snapshot(),...(events.length?{concentrationEvents:events}:{})},s);
}
export function resolveBattleTurnEnd(s:EncounterState,ids:readonly string[],manual:Readonly<Record<string,StatusTurnRolls>>={},registry?:GameDataRegistry){
 const poison=concentrationTickDamage(s,tickStatus(resolveStatusTurn(s,ids,'end',manual,registry),ids,'poisoned'),registry);const env=recurringMoveTurnEnd(concentrationTickDamage(poison,tickEnvironment(poison,ids,registry),registry),ids,registry);const events=[...(env.concentrationEvents??[])];const ticked={...env,combatants:env.combatants.map(c=>{if(c.kind!=='pokemon'||!ids.includes(c.id)||c.currentHP<=0||!concentrating(c,'aqua-ring'))return c;const hp=Math.min(c.maximumHP,c.currentHP+getProficiencyBonus(c.level));if(hp>c.currentHP)events.push(c.name+' Aqua Ring restored '+(hp-c.currentHP)+' HP');return {...c,currentHP:hp};}),...(events.length?{concentrationEvents:events}:{})};return {...ticked,combatants:ticked.combatants.map(c=>{if(c.modifiers?.some(m=>(m.kind==='fake-tears'||m.kind==='metal-sound')&&m.sourceId&&ids.includes(m.sourceId)&&m.expiresRound<=s.turn!.round+1))c={...c,modifiers:c.modifiers.filter(m=>!((m.kind==='fake-tears'||m.kind==='metal-sound')&&m.sourceId&&ids.includes(m.sourceId)&&m.expiresRound<=s.turn!.round+1))};if(!ids.includes(c.id))return c;const {workUpActivity,...rest}=c;let ended=!workUpActivity||(c.kind==='pokemon'&&statusRestrictions(c).incapacitated)?withoutWorkUp(rest):rest;if(concentrating(ended,'rage')&&(!workUpActivity||ended.kind==='pokemon'&&statusRestrictions(ended).incapacitated))ended=stopConcentration(ended);if(ended.kind==='pokemon')ended={...ended,lastFinishedTurn:s.turnNumber??1};if(ended.kind==='pokemon'&&ended.modifiers?.some(m=>m.kind==='yawn'&&(m.amount??0)<=s.turn!.round)){const yawns=ended.modifiers.filter(m=>m.kind==='yawn');ended={...ended,modifiers:ended.modifiers.filter(m=>m.kind!=='yawn')};if(ended.deployment==='active'&&ended.currentHP>0)ended=applyVolatile(ended,'asleep',yawns[0].sourceId!,s.turn!.round,ticked,registry);}return ended.modifiers?.some(m=>m.expiresAtEnd&&m.expiresRound<=s.turn!.round)?{...ended,modifiers:ended.modifiers.filter(m=>!m.expiresAtEnd||m.expiresRound>s.turn!.round)}:ended;})};
}
function expireTurnDefenses(s:EncounterState,ids:readonly string[]):EncounterState{const movement={...s.turn!.movementRemaining};const combatants=s.combatants.map(c=>{if(!ids.includes(c.id)||!c.modifiers?.some(m=>m.expiresOnTurn&&!m.expiresAtEnd&&m.expiresRound<=s.turn!.round))return c;const prior=c.modifiers.some(m=>m.kind==='acupressure'&&m.expiresRound<=s.turn!.round)?clearAcupressure(c):c;const next={...prior,modifiers:prior.modifiers!.filter(m=>!m.expiresOnTurn||m.expiresAtEnd||m.expiresRound>s.turn!.round)};return next;});return reconcileMovement({...s,combatants,turn:{...s.turn!,movementRemaining:movement}},s);}
function escapeLinkedTraps(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry)return s;
 const rng=restoreRandom(s.rngState),events=[...(s.concentrationEvents??[])];
 const combatants=s.combatants.map(c=>{
  if(c.kind!=='pokemon'||c.deployment!=='active'||c.currentHP<=0||!ids.includes(c.id)||statusRestrictions(c).incapacitated)return c;
  const traps=(c.modifiers??[]).filter(m=>['grapple','restrain','anchor'].includes(m.kind));
  if(!traps.length)return c;
  const species=registry.getSpecies(c.pokemon.speciesId);if(!species)throw Error('Unknown species');
  const bonus=getAbilityModifier(effectiveScores(c).str)+(species.savingThrows.includes('str')?getProficiencyBonus(c.level)*(concentrating(c,'meditate')?2:1):0)+saveBoost(c);
  const removed=new Set<typeof traps[number]>();
  for(const m of traps){
   const roll=diceOwner(c.name,'Escape '+m.moveId+' STR save vs DC '+m.dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(c,'save'),disadvantage:statusDisadvantages(c,'save','str'),bonusDice:concentrationRollDice(c,'save',s)},'digital'));
   if(roll.total>=m.dc!)removed.add(m);
   events.push(c.name+' '+m.moveId+' escape: '+roll.total+' vs '+m.dc+(removed.has(m)?' freed':' failed'));
  }
  return {...c,modifiers:c.modifiers!.filter(m=>!removed.has(m))};
 });
 return normalizeConcentration({...s,combatants,rngState:rng.snapshot(),...(events.length?{concentrationEvents:events}:{})},s);
}
function resolvePoisonClouds(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry,select?:SelectMoveReaction){
 if(!s.poisonClouds?.length)return s;
 const active=activePoisonClouds(s).filter(cloud=>!ids.includes(cloud.ownerId)||cloud.expiresRound>s.turn!.round);
 let state:EncounterState={...s,poisonClouds:active};
 if(!registry||!active.length)return state;
 const rng=restoreRandom(s.rngState);
 const events=[...(s.concentrationEvents??[])];
 for(const cloud of active){
  const rule=areaMoves[cloud.moveId];
  for(const id of ids){
   if(!activePoisonClouds(state).includes(cloud))break;
   let target=state.combatants.find(p=>p.id===id);
   if(target?.kind!=='pokemon'||target.deployment!=='active'||target.currentHP<=0||!insidePoisonCloud(state,cloud,target.position))continue;
   const defender=registry.getSpecies(target.pokemon.speciesId);
   if(!defender)throw Error('Unknown species');
   const label=registry.getMove(cloud.moveId)!.name;
   const source=state.combatants.find(p=>p.id===cloud.ownerId);
   if(select&&source?.kind==='pokemon'){
    const reaction=beforeMoveEffect(state,source,target,select,label,rng,'turn-start');
    state=reaction.state;
    if(reaction.avoided)continue;
    target=pokemon(state,id);
   }
   const bonus=getAbilityModifier(effectiveScores(target).con)+(defender.savingThrows.includes('con')?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
   const save=diceOwner(target.name,label+' CON saving throw',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(target,'save'),disadvantage:statusDisadvantages(target,'save','con'),bonusDice:concentrationRollDice(target,'save',state)},'digital'));
   const [count,sides]=cloud.dice.split('d').map(Number);
   const mult=source?moveEffectiveness(state,source,target,'poison',defender,registry,false):typeMultiplier('poison',defender);
   const rolled=diceOwner(target.name,label+' poison damage',()=>resolveDamage({count,sides,modifier:0},cloud.damageBonus,mult,false,rng,{half:!!rule.half&&save.total>=cloud.dc,digital:true}));
   const amount=moveDamageAfterDefense(target,rolled.amount,'poison',mult);
   let updated=concentrationDamage(applyDamage(target,amount,true,state,cloud.ownerId),amount,rng,registry,state);
   if(updated.currentHP>0&&save.total<cloud.dc&&cloud.dc-save.total>=(rule.margin??0))updated=inflictStatus(updated,'poisoned',cloud.ownerId,state,registry);
   if(amount>0&&updated.volatile.some(v=>v.kind==='asleep')&&sleepRecovery(diceOwner(target.name,'Sleep recovery',()=>rng.nextInt(1,20))))updated=recover(updated,'asleep');
   state={...state,combatants:state.combatants.map(p=>p.id===id?updated:p)};
   events.push(label+': '+target.name+' CON '+save.total+' vs '+cloud.dc+', '+amount+' poison damage');
  }
 }
 return {...state,rngState:rng.snapshot(),concentrationEvents:[...(state.concentrationEvents??[]),...events.slice(s.concentrationEvents?.length??0)]};
}
export function resolveBattleTurnStart(s:EncounterState,ids:readonly string[],manual:Readonly<Record<string,StatusTurnRolls>>={},registry?:GameDataRegistry,select?:SelectMoveReaction){
 const expired=expireTurnDefenses({...s,combatants:s.combatants.map(c=>ids.includes(c.id)&&concentrating(c,'charge')&&concentration(c)!.expiresRound<=s.turn!.round?{...c,modifiers:c.modifiers!.map(m=>m.kind==='charge'?{...m,amount:1}:m)}:c)},ids);const clouded=resolvePoisonClouds(expired,ids,registry,select);const burned=concentrationTickDamage(clouded,tickStatus(clouded,ids,'burned'),registry);const started=escapeLinkedTraps(uproarTurn(normalizeConcentration(resolveStatusTurn(burned,ids,'start',manual,registry)),ids,registry,select),ids,registry);return {...started,combatants:started.combatants.map(c=>c.kind==='pokemon'&&statusRestrictions(c).incapacitated?withoutWorkUp(c):c)};
}
/** Internal turn-entry processing, shared by encounter start and turn advancement. */
export function initializeBattleTurn(s:EncounterState,manual:Readonly<Record<string,StatusTurnRolls>>={},registry?:GameDataRegistry,select?:SelectMoveReaction):EncounterState{if(s.status!=='active'||!s.turn)throw new Error('Active turn required');const ids=s.initiative[s.turn.slotIndex].combatantIds;const state=resolveBattleTurnStart(s,ids,manual,registry,select);if(battleOutcome(state).finished)return freeze({...completeEncounter(state,state.version),version:s.version});return state;}

export function campaignBattleRules(settings:{defaultActivePokemonLimit:number},preset:RulesetPreset='classic',overrides:RulesetOverrides={}){return createRulesetSnapshot(preset,{activePokemonLimit:settings.defaultActivePokemonLimit,...overrides});}

export interface StatusTurnRolls { paralysis?:number; sleep?:number; frozen?:number|readonly number[]; frozenSources?:RollSources }
function statusFace(s:EncounterState,rng:ReturnType<typeof restoreRandom>,sides:number,manual?:number){if(s.rules.rollMode==='manual'){if(!Number.isInteger(manual)||manual!<1||manual!>sides)throw new Error('Manual status roll required');return manual!;}if(manual!==undefined)throw new Error('Manual rolls disabled');return rng.nextInt(1,sides);}
export function applyVolatile(p:PokemonCombatant,kind:import('./types').VolatileStatus,sourceId:string,round:number,state?:EncounterState,registry?:GameDataRegistry){if(protectedBy(p,'safeguard')||state&&(kind==='asleep'&&uproarPreventsSleep(state,p)||environmentStatusImmune(state,p,kind)||(registry&&passiveStatusImmune(state,p,kind,registry))))return p;if(p.volatile.some(x=>x.kind===kind)||(p.statusGrace?.[kind]??0)>0)return p;const next={...p,volatile:[...p.volatile,{kind,sourceId,appliedRound:round,remainingRounds:kind==='flinched'?1:3}]};return freeze(kind==='asleep'?stopConcentration(withoutWorkUp(next)):next);}
function recover(p:PokemonCombatant,kind:NonvolatileStatus|import('./types').VolatileStatus,grace=1){return {...p,nonvolatile:p.nonvolatile?.kind===kind?undefined:p.nonvolatile,volatile:p.volatile.filter(x=>x.kind!==kind),statusGrace:{...p.statusGrace,[kind]:grace}};}
function resolveStatusTurn(s:EncounterState,ids:readonly string[],phase:'start'|'end',manual:Readonly<Record<string,StatusTurnRolls>>,registry?:GameDataRegistry){const rng=restoreRandom(s.rngState);const combatants=s.combatants.map(c=>{if(c.kind!=='pokemon'||c.deployment!=='active'||c.currentHP<=0||!ids.includes(c.id))return c;let p=c;const rolls=manual[c.id]??{};if(phase==='start'){return {...p,actionForfeited:false,paralysisBlocked:p.nonvolatile?.kind==='paralyzed'&&paralysisBlocksTurn(diceOwner(p.name,'Paralysis check',()=>statusFace(s,rng,4,rolls.paralysis)))};}const priorGrace=p.statusGrace??{};p={...p,statusGrace:Object.fromEntries(Object.entries(priorGrace).filter(([,n])=>n>1).map(([k,n])=>[k,n-1]))};if(p.nonvolatile?.kind==='frozen'){const source=s.combatants.find(x=>x.id===p.nonvolatile?.sourceId);const sourceLevel=source?.level??p.nonvolatile.sourceLevel;if(!Number.isInteger(sourceLevel)||sourceLevel!<1||sourceLevel!>20)throw new Error('Frozen source missing');const species=registry?.getSpecies(p.pokemon.speciesId);if(!species)throw new Error('Frozen recovery requires species registry');const sources={bonusDice:concentrationRollDice(p,'save',s),advantage:[...concentrationAdvantage(p,'save'),...(rolls.frozenSources?.advantage??[])],disadvantage:[...statusDisadvantages(p,'save','str'),...(rolls.frozenSources?.disadvantage??[])]};const faces=typeof rolls.frozen==='number'?[rolls.frozen]:rolls.frozen;const roll=s.rules.rollMode==='manual'?recordManualD20(0,faces??[],sources):diceOwner(p.name,'Frozen recovery save',()=>rollD20(0,rng,sources,(s.rules.rollMode==='digital'?'digital':'automatic')));if(s.rules.rollMode!=='manual'&&faces!==undefined)throw new Error('Manual rolls disabled');if(frozenRecovery(p,sourceLevel!,roll.natural,species.savingThrows.includes('str'),roll.total-roll.natural).recovered)p=recover(p,'frozen');}if(!p.paralysisBlocked&&p.volatile.some(x=>x.kind==='asleep')&&sleepRecovery(diceOwner(p.name,'Sleep recovery',()=>statusFace(s,rng,20,rolls.sleep))))p=recover(p,'asleep');for(const effect of p.volatile){if(effect.kind!=='flinched'&&effect.appliedRound>=s.turn!.round)continue;if(effect.kind==='flinched'||((effect.remainingRounds??3)<=1))p=recover(p,effect.kind);else p={...p,volatile:p.volatile.map(x=>x.kind===effect.kind?{...x,remainingRounds:(x.remainingRounds??3)-1}:x)};}return p;});return freeze({...s,combatants,rngState:rng.snapshot()});}
/** Explicit endpoint movement with chosen reactions; omitted candidates decline. */
/** Traverse explicit five-foot grid steps. Reactions resolve before leaving reach. */
export function moveWithOpportunity(s:EncounterState,v:number,registry:GameDataRegistry,id:string,destination:Position,reach:Readonly<Record<string,number>>,choices:readonly {actorId:string;moveId:string;movePower?:AbilityKey;manualSleep?:number;manualAbility?:number;declineAbility?:boolean;manualAttack?:readonly number[];manualDamage?:readonly (readonly number[])[];manualSequence?:readonly (number|null)[]}[],path?:readonly Position[],terrainCost:(p:Position)=>number=()=>1,allowElevation=false,completeOnOutcome=true,selectMoveReaction?:SelectMoveReaction){
 active(s,v);const mover=pokemon(s,id);if(!mover.position||statusRestrictions(mover).incapacitated)throw new Error('Invalid mover');
 const verifiedReach={...reach};for(const c of s.combatants){if(c.kind!=='pokemon'||c.sideId===mover.sideId||c.deployment!=='active'||c.currentHP<=0)continue;const species=registry.getSpecies(c.pokemon.speciesId);if(!species)throw new Error('Unknown species');const expected=species.size==='huge'||species.size==='gargantuan'?10:5;if(reach[c.id]!==undefined&&reach[c.id]!==expected)throw new Error('Invalid species reach');verifiedReach[c.id]=expected;}
 const steps=path??[destination];if(!steps.length||battlefieldDistance(steps[steps.length-1],destination)!==0)throw new Error('Path must end at destination');
 const multiplier=statusRestrictions(mover).movementMultiplier;let previous=mover.position,total=0;const candidates=new Set<string>();let preview=s;
 for(const step of steps){const distance=battlefieldDistance(previous,step);if((!allowElevation&&step.elevation!==previous.elevation)||distance!==5)throw new Error('Path requires adjacent five-foot steps');
 if(s.combatants.some(c=>c.id!==id&&c.currentHP>0&&c.position&&(c.kind==='pokemon'?c.deployment==='active':s.rules.trainerParticipation)&&battlefieldDistance(c.position,step)===0))throw new Error('Occupied path');
 const factor=terrainCost(step);if(!Number.isFinite(factor)||factor<1)throw new Error('Blocked terrain');total+=Math.ceil(distance*factor/multiplier);for(const candidate of opportunityCandidates(preview,id,step,verifiedReach))candidates.add(candidate);
 const spent=spendMovement(preview,preview.version,id,Math.ceil(distance*factor/multiplier));preview=reconcileMovement({...spent,combatants:spent.combatants.map(c=>c.id===id?{...c,position:step}:c)},preview);previous=step;}
 if(new Set(choices.map(x=>x.actorId)).size!==choices.length||choices.some(x=>!candidates.has(x.actorId)))throw new Error('Invalid opportunity choice');
 let state=s;const reactions=[];const used=new Set<string>();
 for(const step of steps){const eligible=opportunityCandidates(state,id,step,verifiedReach);for(const choice of choices){if(used.has(choice.actorId)||!eligible.includes(choice.actorId))continue;const result=executeBattleMove(state,state.version,registry,{...choice,targetId:id,selectMoveReaction,reaction:true},completeOnOutcome);used.add(choice.actorId);reactions.push(result);state=result.state;if(state.status!=='active'||state.combatants.find(c=>c.id===id)!.currentHP===0)return freeze({state:{...state,version:v+1},reactions});}
 const cost=Math.ceil(5*terrainCost(step)/multiplier);if((state.turn?.movementRemaining[id]??0)<cost)break;const spent=spendMovement(state,state.version,id,cost);state=freeze(wakeUproar(reconcileMovement({...spent,combatants:spent.combatants.map(c=>c.id===id?{...c,position:{...step}}:c)},state)));}
 return freeze({state:{...state,version:v+1},reactions});
}

export function useBattleMove(s:EncounterState,v:number,registry:GameDataRegistry,input:Omit<Parameters<typeof executeBattleMove>[3],'reaction'>,completeOnOutcome=true){return executeBattleMove(s,v,registry,{...input,reaction:false},completeOnOutcome);}
