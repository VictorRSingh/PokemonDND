import {cleanupTransform} from './transform';
import {cleanupMimic} from './mimic';
import {resolveDestinyBonds} from './destiny-bond';
import {helpingHandDie} from './helping-hand';
import {clearExpiredSmokeBlind} from './smoke-geometry';
import {hasPlusMinus} from './ability-effects';
import {soundMoveBlocked} from './sound-moves';
import {phaseState,clearPhase} from './phase-state';
import {gravityBlocksMove} from './gravity-field';
import { effectiveAbilityId } from './effective-abilities';
import type {GameDataRegistry} from '../data/registry';
import {handlers} from './moves/definitions';
import {effectiveSpeed,defensiveMoves} from './defensive-effects';
import type {Combatant,EncounterState} from './types';
export const concentrationMoves=['curse','uproar','agility','aqua-ring','cotton-guard','calm-mind','barrier','tailwind','meditate','growth','sharpen','nasty-plot','minimize','coil','defend-order','dragon-dance','quiver-dance','shift-gear','tail-glow','charge','rage','acid-armor','cosmic-power','disable','feather-dance','imprison','taunt','fire-spin','geomancy','poison-gas','odor-sleuth','spotlight','laser-focus','magnet-rise','guard-split','guard-swap','speed-swap','flower-shield','gear-up','camouflage','reflect-type','diamond-storm','hail','sandstorm','magma-storm','smokescreen','telekinesis','power-split','gravity','magic-room','wonder-room','double-team','substitute','mimic','outrage','transform'] as const;
export type ConcentrationMove=typeof concentrationMoves[number];
export function concentration(p:Combatant){return p.modifiers?.find(m=>m.kind==='move-charge'&&m.moveId!=='beak-blast'||concentrationMoves.some(k=>k===m.kind))}
export function concentrating(p:Combatant,kind:ConcentrationMove){return concentration(p)?.kind===kind}
export function stopConcentration<T extends Combatant>(p:T):T{return concentration(p)?cleanupTransform({...p,modifiers:p.modifiers!.filter(m=>m.kind!=='flower-shield-eligible'&&m.kind!=='gear-up-eligible'&&(m.kind!=='move-charge'||m.moveId==='beak-blast')&&!concentrationMoves.some(k=>k===m.kind))}):cleanupTransform(p)}
export function withinField(s:EncounterState,owner:Combatant,target:Combatant,radius:number){return s.rules.battlefield!=='grid'||!!owner.position&&!!target.position&&Math.max(Math.abs(owner.position.x-target.position.x),Math.abs(owner.position.y-target.position.y),Math.abs(owner.position.elevation-target.position.elevation))<=radius}
export function barrierBonus(p:Combatant,s?:EncounterState){
 if(p.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0||p.modifiers?.some(m=>m.kind==='miracle-eye'))return 0;
 const eligible=(c:Combatant)=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&concentrating(c,'barrier')&&c.sideId===p.sideId;
 return eligible(p)&&!concentration(p)?.suppressAC||s?.combatants.some(c=>c.id!==p.id&&eligible(c)&&withinField(s,c,p,5))?2:0;
}
export function flowerShieldBonus(p:Combatant,s?:EncounterState){
 if(p.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0||p.modifiers?.some(m=>m.kind==='miracle-eye'))return 0;
 const eligible=(c:Combatant)=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId===p.sideId&&concentrating(c,'flower-shield')&&c.modifiers?.some(m=>m.kind==='flower-shield-eligible'&&m.targetId===p.id);
 return eligible(p)||s?.combatants.some(c=>eligible(c)&&withinField(s,c,p,15))?2:0;
}
export function gearUpActive(p:Combatant,s:EncounterState,registry:GameDataRegistry){
 return p.kind==='pokemon'&&hasPlusMinus(s,p,registry)&&s.combatants.some(c=>c.kind==='pokemon'&&c.currentHP>0&&c.deployment==='active'&&c.sideId===p.sideId&&concentrating(c,'gear-up')&&c.modifiers?.some(m=>m.kind==='gear-up-eligible'&&m.targetId===p.id));
}
export function magneticFluxActive(p:Combatant){return p.kind==='pokemon'&&!p.modifiers?.some(m=>m.kind==='ability-suppression')&&(effectiveAbilityId(p)==='plus'||effectiveAbilityId(p)==='minus')&&!!p.modifiers?.some(m=>m.kind==='magnetic-flux');}
export function tailwindActive(p:Combatant,s?:EncounterState){
 if(p.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0)return false;
 return concentrating(p,'tailwind')||!!s?.combatants.some(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId===p.sideId&&concentrating(c,'tailwind')&&withinField(s,c,p,30));
}
export function growthSides(p:Combatant,s?:EncounterState){
 if(p.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0)return 0;
 const owners=s?.combatants??[p];
 return Math.max(0,...owners.filter(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&concentrating(c,'growth')&&(concentration(c)?.targetId??c.id)===p.id).map(c=>c.level>=10?6:4));
}
export function concentrationRollDice(p:Combatant,kind:'attack'|'save',s?:EncounterState){
 const growth=growthSides(p,s);
 const mist=kind==='save'?Math.max(0,...(p.modifiers??[]).filter(m=>m.kind==='aromatic-mist').map(m=>m.amount??0)):0;
 return [...helpingHandDie(p,s),...(mist?[{label:'Aromatic Mist',sides:mist}]:[]),...(growth?[{label:'Growth',sides:growth}]:[]),...(kind==='attack'&&concentrating(p,'sharpen')?[{label:'Sharpen',sides:p.level>=10?6:4}]:[])];
}
export function linkedSaveAdvantage(recipient:Combatant,source:Combatant){return source.modifiers?.some(m=>m.kind==='play-nice'&&m.sourceId===recipient.id)?['Play Nice']:[];}
export function concentrationAdvantage(p:Combatant,kind:'save'|'ability',ability?:string):readonly string[]{return [...(kind==='save'&&magneticFluxActive(p)?['Magnetic Flux']:[]),...(kind==='save'&&concentrating(p,'geomancy')?['Geomancy']:kind==='save'&&concentrating(p,'cosmic-power')?['Cosmic Power']:kind==='ability'&&ability==='str'&&concentrating(p,'rage')?['Rage']:[])]}
export function rageDamageBonus(p:Combatant){return concentrating(p,'rage')?(p.level>=17?6:p.level>=10?4:p.level>=5?2:1):0}
export function chargeReady(p:Combatant,s:EncounterState){return concentrating(p,'charge')&&concentration(p)?.amount===1&&!!s.turn&&s.initiative[s.turn.slotIndex]?.combatantIds.includes(p.id)}
export function linkedConcentration(s:EncounterState,targetId:string,kind:ConcentrationMove){
 return s.combatants.filter(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&concentrating(c,kind)&&concentration(c)?.targetId===targetId);
}
export function imprisonBlocksMove(s:EncounterState,actor:Combatant,moveId:string){
 return linkedConcentration(s,actor.id,'imprison').some(c=>c.kind==='pokemon'&&c.pokemon.learnedMoves.some(m=>m.moveId===moveId));
}
export function odorBlocksMove(s:EncounterState,actor:Combatant,moveId:string,buffChoice?:string){
 const boosts=(defensiveMoves[moveId]?.ac??0)>0||['cotton-guard','minimize','acid-armor','charge','coil','quiver-dance','defend-order','barrier','stockpile','kinesis','withdraw','acupressure'].includes(moveId)||moveId==='bulk-up'&&buffChoice==='ac'||moveId==='power-trick'&&Object.prototype.hasOwnProperty.call(actor.abilityScores,buffChoice??'')&&actor.abilityScores[buffChoice as keyof Combatant['abilityScores']]>actor.armorClass;
 return boosts&&linkedConcentration(s,actor.id,'odor-sleuth').length>0;
}
export function ragePowderSources(s:EncounterState,actor:Combatant){return (actor.modifiers??[]).filter(m=>m.kind==='rage-powder'&&s.combatants.some(c=>c.id===m.sourceId&&c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0));}
export function moveRestriction(s:EncounterState,actor:Combatant,moveId:string,targetId?:string,damaging=true,buffChoice?:string):string|undefined{
 if(gravityBlocksMove(s,actor,moveId))return 'Gravity prevents this move';
 const phase=phaseState(actor);if(phase&&(phase.moveId!==moveId||phase.amount!==1))return 'Finish the phased move on your next turn';
 if(soundMoveBlocked(actor,moveId))return 'Throat Chop prevents sound-based moves';
 if(targetId!==undefined){const handler=handlers[moveId];const attack=moveId==='struggle'||!!handler&&handler.save?.mode!=='damage'&&handler.itemEffect!=='swap-on-failed-save';if(attack){const lures=s.combatants.filter(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId!==actor.sideId&&c.modifiers?.some(m=>m.kind==='follow-me')&&withinField(s,c,actor,50));if(lures.length&&!lures.some(c=>c.id===targetId))return 'Follow Me requires attacking its caster';}}
 const lures=ragePowderSources(s,actor);const attackRule=handlers[moveId];
 const damagingSingle=moveId==='struggle'||!!attackRule&&!attackRule.statusOnly&&!!(attackRule.dice.length||attackRule.damageFormula);
 if(lures.length&&(!damagingSingle||targetId!==undefined&&!lures.some(m=>m.sourceId===targetId)))return 'Rage Powder requires a damaging move against its caster';
 if(odorBlocksMove(s,actor,moveId,buffChoice))return 'AC increase blocked by Odor Sleuth';
 if(s.turn&&s.initiative[s.turn.slotIndex]?.combatantIds.includes(actor.id)&&actor.modifiers?.some(m=>m.kind==='encore'&&m.moveId!==moveId&&(m.appliedRound??0)<=s.turn!.round&&m.expiresRound>=s.turn!.round))return 'Encore requires the previously used move';
 if(s.turn&&s.initiative[s.turn.slotIndex]?.combatantIds.includes(actor.id)&&actor.modifiers?.some(m=>m.kind==='torment'&&m.moveId===moveId&&m.expiresRound===s.turn!.round))return 'Blocked by Torment on this turn';
 if(['spit-up','swallow'].includes(moveId)&&!actor.modifiers?.some(m=>m.kind==='stockpile'))return 'Stockpile required';
 if(moveId==='aurora-veil'&&(!s.rules.weather||s.environment?.weather!=='hail'||s.environment.weatherUntil<=(s.turn?.round??0)))return 'Aurora Veil requires hail';
 if(['sunny-day','rain-dance'].includes(moveId)&&!s.rules.weather)return 'Weather disabled by campaign rules';
 if(actor.modifiers?.some(m=>m.kind==='amnesia'&&m.targetId===moveId))return 'Move forgotten by Amnesia';
 if(moveId==='dream-eater'&&targetId&&!s.combatants.some(p=>p.id===targetId&&p.kind==='pokemon'&&p.volatile.some(m=>m.kind==='asleep')))return 'Dream Eater requires a sleeping target';
 if(moveId==='snore'&&(actor.kind!=='pokemon'||!actor.volatile.some(effect=>effect.kind==='asleep')))return 'Snore requires the user to be asleep';
 if(moveId==='endeavor'&&(s.turn?.round??0)<=1)return 'Endeavor cannot be used in round one';
 if(moveId==='first-impression'&&actor.kind==='pokemon'&&(actor.lastFinishedTurn??0)>=(actor.enteredTurn??1))return 'First Impression requires first turn after entering';
 if(moveId==='fake-out'&&s.turn?.round!==1)return 'Fake Out is only usable in round one';
 if(moveId==='tickle'&&(actor.kind!=='pokemon'||actor.lastMeleeAttackTurn!==(s.turnNumber??1)))return 'Tickle requires a melee attack this turn';
 if(moveId==='last-resort'&&actor.kind==='pokemon'){const required=actor.pokemon.learnedMoves.map(m=>m.moveId).filter(id=>id!=='last-resort');if(required.some(id=>!actor.usedMoveIds?.includes(id)))return 'Last Resort requires using every other known move this combat';}
 if(linkedConcentration(s,actor.id,'disable').some(c=>concentration(c)?.moveId===moveId))return 'Disabled by Disable';
 if(imprisonBlocksMove(s,actor,moveId))return 'Blocked by Imprison';
 const tauntSources=linkedConcentration(s,actor.id,'taunt');
 // If multiple Taunts name different attackers, any one of those casters is a legal target.
 if(tauntSources.length&&(!damaging||targetId===undefined||!tauntSources.some(c=>targetId===c.id)))return 'Taunt requires a damaging attack against one of its casters';
 return undefined;
}
export function reconcileMovement(s:EncounterState,before:EncounterState):EncounterState{
 if(!s.turn)return s;
 const movement={...s.turn.movementRemaining},debt={...s.turn.movementDebt};
 for(const c of s.combatants){
  const old=before.combatants.find(x=>x.id===c.id);
  if(!old||movement[c.id]===undefined)continue;
  const delta=(effectiveSpeed(c,'walking',s)-effectiveSpeed(old,'walking',before))*(1+(s.turn.dashCount?.[c.id]??0));
  if(!delta)continue;
  const net=movement[c.id]-(debt[c.id]??0)+delta;
  movement[c.id]=Math.max(0,net);
  if(net<0)debt[c.id]=-net;else delete debt[c.id];
 }
 return {...s,turn:{...s.turn,movementRemaining:movement,...(Object.keys(debt).length||s.turn.movementDebt?{movementDebt:debt}:{})}};
}
export function protectedBy(p:Combatant,kind:'safeguard'|'mist'){return (p.modifiers??[]).some(m=>m.kind===kind)}
export function cancelConcentration(s:EncounterState,id:string){
 const actor=s.combatants.find(c=>c.id===id);
 if(s.status!=='active'||!s.turn||!s.initiative[s.turn.slotIndex]?.combatantIds.includes(id)||actor?.kind!=='pokemon'||actor.deployment!=='active'||actor.currentHP<=0)throw Error('Concentration cancellation requires the current actor');
 const effect=concentration(actor);if(!effect)throw Error('No active concentration');
 const next=normalizeConcentration({...s,version:s.version+1,combatants:s.combatants.map(c=>c.id===id?stopConcentration(c):c)},s);
 return {state:next,message:actor.name+' voluntarily ended '+effect.kind+' concentration'};
}
export function withinUproar(s:EncounterState,owner:Combatant,target:Combatant){return owner.kind==='pokemon'&&owner.deployment==='active'&&owner.currentHP>0&&concentrating(owner,'uproar')&&(s.rules.battlefield!=='grid'||!!owner.position&&!!target.position&&Math.max(Math.abs(owner.position.x-target.position.x),Math.abs(owner.position.y-target.position.y),Math.abs(owner.position.elevation-target.position.elevation))<=30)}
export function uproarPreventsSleep(s:EncounterState,p:Combatant){return s.combatants.some(c=>withinUproar(s,c,p))}
export function wakeUproar(s:EncounterState):EncounterState{return {...s,combatants:s.combatants.map(c=>c.kind==='pokemon'&&c.volatile.some(x=>x.kind==='asleep')&&uproarPreventsSleep(s,c)?{...c,volatile:c.volatile.filter(x=>x.kind!=='asleep')}:c)}}
function lostSkyDropTarget(s:EncounterState,owner:Combatant){
 const charge=concentration(owner);
 return charge?.moveId==='sky-drop'&&!s.combatants.some(target=>target.id===charge.targetId&&target.kind==='pokemon'&&target.deployment==='active'&&target.currentHP>0&&target.modifiers?.some(m=>m.kind==='grapple'&&m.moveId==='sky-drop'&&m.sourceId===owner.id&&withinField(s,owner,target,m.reach??5)));
}
export function normalizeConcentration(s:EncounterState,before:EncounterState=s):EncounterState{
 if(s.combatants.some(c=>c.kind==='pokemon'&&c.destinyBondFaint))s=resolveDestinyBonds(s);
 const combatants=s.combatants.map(c=>c.kind==='pokemon'&&concentration(c)&&(c.currentHP<=0||c.deployment!=='active'||c.paralysisBlocked||c.nonvolatile?.kind==='frozen'||c.volatile.some(m=>m.kind==='asleep')||s.status==='completed'||lostSkyDropTarget(s,c)||(concentrating(c,'curse')||concentrating(c,'fire-spin')||concentrating(c,'odor-sleuth')||concentrating(c,'spotlight')||concentrating(c,'guard-split')||concentrating(c,'guard-swap')||concentrating(c,'speed-swap'))&&!s.combatants.some(t=>t.id===concentration(c)?.targetId&&t.kind==='pokemon'&&t.deployment==='active'&&t.currentHP>0))?stopConcentration(c):c);
 const cleaned=combatants.map(c=>{const old=before.combatants.find(p=>p.id===c.id);return c.kind==='pokemon'&&c.currentHP>0&&old&&concentrating(old,'outrage')&&!concentrating(c,'outrage')&&!c.volatile.some(m=>m.kind==='confused')?{...c,volatile:[...c.volatile,{kind:'confused' as const,sourceId:c.id,appliedRound:s.turn?.round??1,remainingRounds:3}]}:c;}).map(cleanupMimic).map(cleanupTransform).map(c=>c.kind==='pokemon'&&c.modifiers?.some(m=>m.kind==='damage-chain')&&(c.currentHP<=0||c.deployment!=='active'||c.paralysisBlocked||c.nonvolatile?.kind==='frozen'||c.volatile.some(m=>m.kind==='asleep')||c.modifiers?.some(m=>m.kind==='damage-chain'&&m.moveId==='rollout')&&effectiveSpeed(c,'walking',s)===0)?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='damage-chain')}:c);
 const curseCleaned=cleaned.map(c=>c.modifiers?.some(m=>m.kind==='curse-target')?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='curse-target'||(()=>{const owner=cleaned.find(o=>o.id===m.sourceId);return !!owner&&concentrating(owner,'curse')&&concentration(owner)?.targetId===c.id&&(s.turn?.round??0)<m.expiresRound})())}:c);
 const speedCleaned=curseCleaned.map(c=>c.kind==='pokemon'&&c.modifiers?.some(m=>m.kind==='flame-charge')&&(c.currentHP<=0||c.deployment!=='active'||c.paralysisBlocked||c.nonvolatile?.kind==='frozen'||c.volatile.some(m=>m.kind==='asleep'))?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='flame-charge')}:c);
 const exchanges=speedCleaned.map(c=>c.modifiers?.some(m=>m.kind==='guard-swap-target'||m.kind==='speed-swap-target')?{...c,modifiers:c.modifiers.filter(m=>{if(m.kind!=='guard-swap-target'&&m.kind!=='speed-swap-target')return true;const owner=speedCleaned.find(x=>x.id===m.sourceId);return !!owner&&concentration(owner)?.kind===(m.kind==='guard-swap-target'?'guard-swap':'speed-swap')&&concentration(owner)?.targetId===c.id;})}:c);
 const linked=exchanges.map(c=>c.kind==='pokemon'&&c.modifiers?.some(m=>['grapple','restrain','anchor','switch-lock'].includes(m.kind)||m.kind==='raised'&&m.moveId==='telekinesis')?{...c,modifiers:c.modifiers.filter(m=>{
 if(!['grapple','restrain','anchor','switch-lock'].includes(m.kind)&&!(m.kind==='raised'&&m.moveId==='telekinesis'))return true;
 if(m.kind==='switch-lock'&&m.moveId==='fairy-lock')return c.currentHP>0&&c.deployment==='active';
 const owner=cleaned.find(p=>p.id===m.sourceId);
 if(m.kind==='restrain'&&m.moveId==='sticky-web')return c.currentHP>0&&c.deployment==='active';
 if(m.moveId==='sky-drop'&&concentration(owner??c)?.moveId!=='sky-drop')return false;
 return c.currentHP>0&&c.deployment==='active'&&owner?.kind==='pokemon'&&owner.currentHP>0&&owner.deployment==='active'&&(m.moveId!=='telekinesis'||concentration(owner)?.kind==='telekinesis')&&(m.kind!=='grapple'||m.moveId==='telekinesis'||!owner.paralysisBlocked&&owner.nonvolatile?.kind!=='frozen'&&!owner.volatile.some(x=>x.kind==='asleep')&&withinField(s,owner,c,m.reach??5));
 })}:c);
 const lures=linked.map(c=>c.modifiers?.some(m=>m.kind==='rage-powder')?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='rage-powder'||linked.some(p=>p.id===m.sourceId&&p.kind==='pokemon'&&p.deployment==='active'&&p.currentHP>0))}:c);
 const flux=lures.map(c=>c.modifiers?.some(m=>m.kind==='magnetic-flux')?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='magnetic-flux'||lures.some(p=>p.id===m.sourceId&&p.kind==='pokemon'&&p.currentHP>0&&p.deployment==='active'))}:c);
 const withCombatants={...s,combatants:flux.map(c=>phaseState(c)&&(s.status==='completed'||c.currentHP<=0||gravityBlocksMove(s,c,phaseState(c)?.moveId??'')||c.kind==='pokemon'&&(c.deployment!=='active'||c.nonvolatile?.kind==='frozen'||c.paralysisBlocked||c.volatile.some(m=>m.kind==='asleep')))?clearPhase(c):c)};
 const zones=(withCombatants.zones??[]).filter(z=>{
  const round=withCombatants.turn?.round??0;
  if(z.kind==='sludge-bomb'?round>z.expiresRound:z.kind!=='smokescreen'&&round>=z.expiresRound)return false;
  const owner=flux.find(c=>c.id===z.ownerId);
  return !!owner&&owner.currentHP>0&&(owner.kind!=='pokemon'||owner.deployment==='active')&&(!z.concentration||!!owner.modifiers?.some(m=>m.kind===z.kind));
 });
 return wakeUproar(reconcileMovement(clearExpiredSmokeBlind({...withCombatants,...(withCombatants.zones?{zones}:{})}),before));
}
