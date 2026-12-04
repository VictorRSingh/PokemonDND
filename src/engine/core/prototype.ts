import type {AttackBreakdown} from './attack-breakdown';
import {battleMoveTargetEligible} from './support-moves';
import { registerCombatant,startEncounter } from './encounter';
import { supportedBattleMoves,useBattleMove,advanceBattleTurn } from './battle';
import { environmentAt } from './environment';
import type { EncounterState } from './types';
import type { GameDataRegistry } from '../data/registry';
export function prototypeChoices(registry:GameDataRegistry){return registry.species.filter(s=>s.learnset.some(m=>m.minimumLevel<=s.baseLevel&&supportedBattleMoves().includes(m.moveId))).map(s=>({id:s.id,name:s.name,level:s.baseLevel}));}
export function startPrototype(state:EncounterState,registry:GameDataRegistry,ids:readonly [string,string],configure?:(state:EncounterState)=>EncounterState){
 if(state.rules.rollMode==='manual')throw new Error('Prototype requires automatic or digital rolls');
 for(const [i,id] of ids.entries()){
 const s=registry.getSpecies(id);if(!s)throw new Error('Unknown species');
 const learnedMoves=registry.getLearnableMoves(id,s.baseLevel).flatMap(x=>x.kind==='defined'&&supportedBattleMoves().includes(x.move.id)?[{moveId:x.move.id,pp:x.move.pp.kind==='limited'?{kind:'limited' as const,remaining:x.move.pp.maximum}:{kind:'unlimited' as const}}]:[]);
 if(!learnedMoves.length)throw new Error('No supported moves');
 const p={id:`side-${i}`,speciesId:s.id,level:s.baseLevel,xp:0,abilityScores:s.abilityScores,armorClass:s.armorClass,maximumHP:s.baseHP,currentHP:s.baseHP,learnedMoves};
 state=registerCombatant(state,{...p,kind:'pokemon',sideId:p.id,name:s.name,speed:s.speed,temporaryHP:0,deployment:'active',volatile:[],pokemon:p,position:{x:i*5,y:0,elevation:0}},state.version);
 }
 state=configure?configure(state):state;return startEncounter(state,state.version);
}
export function prototypeAction(state:EncounterState,registry:GameDataRegistry,moveId?:string,selectedActor?:string,selectedTarget?:string,completeOnOutcome=true,buffChoice?:import('./special-moves').BuffChoice,areaPoint?:import('./types').Position,selectMoveReaction?:import('./move-reactions').SelectMoveReaction,targetIds?:readonly string[],damageTypeChoice?:import('../data/types').ElementalType,defensiveTypeChoice?:import('../data/types').ElementalType):{state:EncounterState;message:string;attackBreakdown?:AttackBreakdown;targetResults?:import('./attack-breakdown').MoveTargetResolution[]}{
 if(state.status!=='active'||!state.turn)throw new Error('Battle is not active');
 const slot=state.initiative[state.turn.slotIndex];const actorId=selectedActor??slot.combatantIds[0];if(!slot.combatantIds.includes(actorId))throw new Error('Wrong turn');const actor=state.combatants.find(c=>c.id===actorId)!;
 if(!moveId){const next=advanceBattleTurn(state,state.version,actorId,{},registry,selectMoveReaction);return {state:next,message: (slot.combatantIds.length>1?`${actor.name} ended the shared turn (${slot.combatantIds.map(id=>state.combatants.find(c=>c.id===id)?.name??id).join(' / ')})`:`${actor.name} ended its turn`)+ (next.environmentEvents?.length?` | ${next.environmentEvents.join(" | ")}`:"")};}
 const sunnyImmediate=actor.kind==='pokemon'&&!actor.modifiers?.some(m=>m.kind==='move-charge'&&m.moveId===moveId)&&['solar-beam','solar-blade'].includes(moveId)&&environmentAt(state).weather==='sun';const target=state.combatants.find(c=>battleMoveTargetEligible(actor,c,moveId,sunnyImmediate,registry)&&(!selectedTarget||c.id===selectedTarget));if(!target)throw new Error('No eligible target');
 const r=useBattleMove(state,state.version,registry,{actorId,targetId:target.id,...(targetIds?{targetIds}:{}),moveId,buffChoice,damageTypeChoice,defensiveTypeChoice,areaPoint,selectMoveReaction},completeOnOutcome);const a=r.attack,d=r.damage,after=r.state.combatants.find(c=>c.id===target.id)!;
 const rawTargets=(r as typeof r&{targetResults?:readonly {targetId:string;attack?:NonNullable<typeof r.attack>;save?:NonNullable<typeof r.save>;amount:number;hpLost:number;temporaryHpLost:number;skipped?:'target-unavailable'}[]}).targetResults;
 const targetResults=rawTargets?.map(result=>({targetId:result.targetId,target:state.combatants.find(c=>c.id===result.targetId)?.name??result.targetId,...(result.attack?{hit:result.attack.hit,natural:result.attack.roll.natural}:{}),...(result.save?{save:{ability:result.save.ability,total:result.save.roll.total,dc:result.save.dc,success:result.save.success}}:{}),amount:result.amount,hpLost:result.hpLost,temporaryHpLost:result.temporaryHpLost,...(result.skipped?{skipped:result.skipped}:{})}));
 const evidence=(a:NonNullable<typeof r.attack>,d:typeof r.damage,amount:number,afterType:number,hpLost:number,temporaryHpLost:number,automaticHit=false,critical=a.critical,defenseReduction=0):AttackBreakdown=>({actor:actor.name,target:target.name,move:registry.getMove(moveId)?.name??moveId,...('resolvedDamageType'in r&&r.resolvedDamageType?{damageType:r.resolvedDamageType as import('../data/types').ElementalType}:{}),accuracy:{rolls:a.roll.rolls,selectedIndex:a.roll.selectedIndex,modifier:a.roll.modifier,...(a.roll.bonusDice?{bonusDice:a.roll.bonusDice}:{}),total:a.roll.total,ac:a.ac,hit:a.hit,critical,condition:a.roll.condition},...(automaticHit?{automaticHit:true}:{}),...(defenseReduction?{defenseReduction}:{}),...(d?{damage:{rolls:d.rolls.map(roll=>({faces:roll.rolls,sides:roll.expression.sides,modifier:roll.expression.modifier,total:roll.total})),selectedIndex:d.rolls.findIndex(roll=>roll.total===Math.min(...d.rolls.map(x=>x.total))),subtotal:d.subtotal,...(d.preTypeMultiplier?{preTypeMultiplier:d.preTypeMultiplier}:{}),typeMultiplier:d.multiplier,afterType,final:amount}}:a.hit?{fixedDamage:amount}:{}),hpLost,temporaryHpLost});
 if(moveId==='belch'&&buffChoice==='consume-berry'&&r.save&&!r.save.success)return {state:r.state,message:actor.name+' used Belch: consumed held berry, forced failed CON save, '+r.amount+' damage'};
 if('supportMessage' in r&&r.supportMessage)return {state:r.state,message:actor.name+' used '+(registry.getMove(moveId)?.name??moveId)+': '+r.supportMessage};
 const attackBreakdown=a?evidence(a,d,r.amount,'afterType' in r?r.afterType??0:d?.amount??0,target.currentHP-after.currentHP,target.temporaryHP-after.temporaryHP,'automaticHit' in r&&r.automaticHit===true):undefined;
 if(attackBreakdown&&targetResults)attackBreakdown.targetResults=targetResults;
 if(attackBreakdown&&'quickMovement' in r&&r.quickMovement)attackBreakdown.quickMovement=r.quickMovement;
 if(moveId==='string-shot'&&a?.hit){const effect='effectPrevented' in r&&r.effectPrevented?r.effectPrevented:'Speed reduced by 10 ft (stackable)';if(attackBreakdown)attackBreakdown.effectText=effect;return {state:r.state,attackBreakdown,message:actor.name+' used String Shot: hit, '+target.name+' - '+effect};}
 const restored=r.state.combatants.find(c=>c.id===actor.id)!.currentHP-actor.currentHP;if(attackBreakdown&&restored>0)attackBreakdown.hpRestored=restored;if(attackBreakdown&&'recoilDamage' in r&&r.recoilDamage)attackBreakdown.recoilDamage=r.recoilDamage;
 if(attackBreakdown&&'defenseReduction' in r&&r.defenseReduction)attackBreakdown.defenseReduction=r.defenseReduction;
 const multiHit='multiHit' in r?r.multiHit:undefined;
 if(attackBreakdown?.automaticHit&&!(moveId==='swift'&&targetResults))return {state:r.state,attackBreakdown,message:actor.name+' used '+(registry.getMove(moveId)?.name??moveId)+': automatic hit, '+r.amount+' damage'};
 if(attackBreakdown&&multiHit){
  attackBreakdown.multiHit={strikes:multiHit.strikes.map(h=>evidence(h.attack,h.damage,h.amount,h.afterType,h.hpLost,h.temporaryHpLost,h.automatic,h.critical,h.defenseReduction)),controlRolls:multiHit.controlRolls,total:r.amount};
  delete attackBreakdown.damage;delete attackBreakdown.fixedDamage;
  const hits=multiHit.strikes.filter(h=>h.attack.hit).length;
  return {state:r.state,attackBreakdown,message:actor.name+' used '+(registry.getMove(moveId)?.name??moveId)+': '+hits+'/'+multiHit.strikes.length+' strikes hit, '+r.amount+' total damage'};
 }
 if(targetResults)return {state:r.state,attackBreakdown,targetResults,message:actor.name+' used '+(registry.getMove(moveId)?.name??moveId)+': resolved '+targetResults.length+' selected attacks'};
 return {state:r.state,attackBreakdown,message:`${state.combatants.find(c=>c.id===actorId)?.name} used ${registry.getMove(moveId)?.name??moveId}: ${'save' in r&&r.save?`${r.save.ability.toUpperCase()} save ${r.save.roll.total} vs DC ${r.save.dc}: ${r.save.success?'success':'failed'}${r.amount?', '+r.amount+' damage':''}`:r.attack?`roll ${r.attack.roll.rolls.length>1?`[${r.attack.roll.rolls.join(", ")}] (${r.attack.roll.condition}, selected ${r.attack.roll.natural})`:r.attack.roll.natural} + (${r.attack.roll.modifier})${r.attack.roll.bonusDice?.map(b=>' + '+b.value+' ('+b.label+')').join('')??''} = ${r.attack.roll.total} vs AC ${r.attack.ac}, ${r.attack.hit?`${r.amount} damage${restored>0?', restored '+restored+' HP':''}${'secondarySave' in r&&r.secondarySave?`, ${r.secondarySave.ability.toUpperCase()} save ${r.secondarySave.roll.total} vs DC ${r.secondarySave.dc}: ${r.secondarySave.success?'success':'failed'}`:''}${r.damage?` (subtotal ${r.damage.subtotal}, type ×${r.damage.multiplier})`:''}`:'miss'}`:'action forfeited'}`};
}
