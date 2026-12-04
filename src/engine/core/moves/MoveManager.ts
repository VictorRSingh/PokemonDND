import { statusRestrictions } from '../status-rules';
import { resolveAreaMove } from './resolve-area';
import { resolveSupportMove } from './resolve-support';
import { resolveDirectMove } from './resolve-direct';
import { resolveStatusMove } from './resolve-status';
import type { DirectMoveContext } from './context';
import { moveApproach } from "../special-moves";
import { supportMoves } from "../support-moves";
import { reactionMoveIds } from "../move-reactions";
import type { GameDataRegistry } from "../../data/registry";
import { areaMoves } from "../area-moves";
import type { Combatant, EncounterState, PokemonCombatant } from "../types";
import { handlers, statusSaves, debuffs } from './definitions';
import { moveRegistryAdditions } from './registry-additions';
import { chargedMove, chargedMoveReady } from './mechanics/charged-move';
import { environmentAt, weatherBallType } from '../environment';
import type { ElementalType } from '../../data/types';
import {multiAttackType,revelationDanceType} from './mechanics/dynamic-typing';
import {activeHeldItem} from '../item-suppression';
import {naturalGiftType} from './mechanics/berry-types';

const hiddenPowerTypes:readonly ElementalType[]=['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
export function resolveHiddenPowerType(rng:Pick<DirectMoveContext['rng'],'nextInt'>):ElementalType{let roll:number;do{roll=rng.nextInt(1,20);}while(roll>=19);return hiddenPowerTypes[roll-1];}

export function battleMoveRange(registry:GameDataRegistry,actor:PokemonCombatant,moveId:string):number|undefined {
 const plan=getMovePlan(moveId),definition=registry.getMove(moveId),species=registry.getSpecies(actor.pokemon.speciesId);if(!definition||!species||plan.kind==='unsupported'||plan.kind==='reaction')return undefined;
 const approach=moveApproach(moveId);
 if(approach)return approach.targetRange??((species.size==='huge'||species.size==='gargantuan'?10:5)+approach.distance);
 return definition.range.trim().toLowerCase()==='melee'?(species.size==='huge'||species.size==='gargantuan'?10:5):plan.handler?.range??plan.debuff??plan.status?.range??plan.support?.range??60;
}

export function battleMoveTiming(s:EncounterState,actor:Combatant,moveId:string,timing:string|undefined,targetId?:string){if(actor.kind==='pokemon'&&chargedMoveReady(actor,moveId)){if(moveId==='future-sight')return 'free action';if(moveId==='swords-dance')return '1 bonus action';}const rule=getMovePlan(moveId).handler;if(rule?.repeat&&rule.repeat!=='scaled'&&s.combatants.some(c=>(targetId===undefined||c.id===targetId)&&c.modifiers?.some(m=>m.kind===rule.trap&&m.sourceId===actor.id&&m.moveId===moveId&&m.lastUseRound!==s.turn?.round)))return '1 bonus action';return timing;}

export function moveBlockedByRecharge(actor:Combatant,moveId:string){
 if(actor.modifiers?.some(m=>m.kind==='move-recharge'&&m.moveId===moveId))return true;
 if(!actor.modifiers?.some(m=>m.kind==='attack-recharge'))return false;
 const {handler,area}=getMovePlan(moveId);
 return moveId==='struggle'||!!handler&&handler.itemEffect!=='swap-on-failed-save'||!!area?.dice&&!area.sleepPool;
}

export function supportedBattleMoves(){return moveRegistry().ids;}

/** Single registry for metadata and resolver routing. Existing priority is preserved. */
function buildMovePlan(moveId:string){
 const handler=handlers[moveId],support=supportMoves[moveId],area=areaMoves[moveId],status=statusSaves[moveId],debuff=debuffs[moveId],struggle=moveId==='struggle';
 const kind=support&&area?'area':support?'support':status||debuff?'status':handler||struggle?'direct':reactionMoveIds.some(id=>id===moveId)?'reaction':'unsupported';
 return Object.freeze({kind,handler,support,area,status,debuff,struggle} as const);
}

export type MovePlan = ReturnType<typeof buildMovePlan>;
let registered: {ids:readonly string[];plans:ReadonlyMap<string,MovePlan>;unsupported:MovePlan}|undefined;
// Lazily initialize after the engine's legacy imports have completed.
function moveRegistry(){
 if(!registered){
  const registeredIds=[...new Set([...Object.keys(handlers),...Object.keys(debuffs),...Object.keys(statusSaves),...Object.keys(supportMoves),...reactionMoveIds,'struggle'])];
  const additions=new Set<string>(moveRegistryAdditions);
  const ids=Object.freeze([...registeredIds.filter(id=>!additions.has(id)),...moveRegistryAdditions.filter(id=>registeredIds.includes(id))]);
  const plans=new Map(ids.map(id=>[id,buildMovePlan(id)]));
  if(plans.size!==ids.length)throw Error('Duplicate registered move ID');
  registered={ids,plans,unsupported:buildMovePlan('')};
 }
 return registered;
}
/** Stable registry entry; unregistered IDs never resolve inherited object properties. */
export function getMovePlan(moveId:string):MovePlan{const {plans,unsupported}=moveRegistry();return plans.get(moveId)??unsupported;}

/** A thaw move bypasses only the frozen condition, never another incapacitating effect. */
export function canThawWithMove(actor:Combatant,moveId:string){
 if(actor.kind!=='pokemon'||actor.actionForfeited||actor.nonvolatile?.kind!=='frozen')return false;
 const plan=getMovePlan(moveId);
 return !!(plan.handler?.thawUser||plan.area?.thawUser)&&!statusRestrictions({...actor,nonvolatile:undefined}).incapacitated;
}

/** Called only after common command validation, resource reservation and applicable target reactions. */
export function resolveMove(plan:MovePlan,context:DirectMoveContext){
 if(plan!==getMovePlan(context.input.moveId)&&!(context.input.moveId==='vital-throw'&&plan.kind==='direct'&&plan.handler?.charge===false))throw Error('Move plan does not match the validated command');
 if(context.input.moveId==='natural-gift'&&plan.handler)return resolveDirectMove({...context,handler:{...plan.handler,type:naturalGiftType(activeHeldItem(context.s,context.actor))}});
 if(context.input.moveId==='multi-attack'&&plan.handler)return resolveDirectMove({...context,handler:{...plan.handler,type:multiAttackType(context.actor,context.registry,context.input.damageTypeChoice)}});
 if(context.input.moveId==='revelation-dance'&&plan.handler)return resolveDirectMove({...context,handler:{...plan.handler,type:revelationDanceType(context.actor)}});
 if(context.input.moveId==='weather-ball'&&plan.handler)return resolveDirectMove({...context,handler:{...plan.handler,type:weatherBallType(environmentAt(context.s).weather)}});
 if(context.input.moveId==='hidden-power'&&plan.handler)return resolveDirectMove({...context,handler:{...plan.handler,type:resolveHiddenPowerType(context.rng)}});
 if(context.input.moveId==='flying-press'&&plan.handler){const type=context.input.damageTypeChoice;if(type!=='fighting'&&type!=='flying')throw Error('Choose Flying Press fighting or flying damage');return resolveDirectMove({...context,handler:{...plan.handler,type}});}
 if(plan.support?.effect==='charge'){
  const ready=chargedMoveReady(context.actor,context.input.moveId);
  const sunnyInstant=!chargedMove(context.actor,context.input.moveId)&&(['solar-beam','solar-blade'].includes(context.input.moveId)&&environmentAt(context.s).weather==='sun'||context.input.moveId==='future-sight'&&context.input.buffChoice!=='delay');
  if(!ready&&!sunnyInstant)return resolveSupportMove(context,plan.support);
  const release=ready?{...context,chargeRelease:true}:context;
  if(plan.area)return resolveAreaMove(release);
  if(plan.handler)return resolveDirectMove(release);
  throw Error('Charged move has no release resolver');
 }
 switch(plan.kind){
  case 'area': return resolveAreaMove(context);
  case 'support': return resolveSupportMove(context,plan.support);
  case 'status': return resolveStatusMove(context);
  case 'direct': return resolveDirectMove({...context,chargeRelease:chargedMoveReady(context.actor,context.input.moveId)});
  default: throw Error('Manual resolution required: unsupported move');
 }
}
