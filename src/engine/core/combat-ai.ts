import {bindingActions,bindingKind,bindingLabel} from './moves/mechanics/bindings';
import type {SelectMoveReaction} from './move-reactions';
import {concentrating,concentration,moveRestriction} from './concentration';
import {attackApproachPath,moveApproach} from './special-moves';
import {moveResourceAvailable} from './defensive-effects';
import {supportMoves,battleMoveTargets,battleAreaSelectionRule} from './support-moves';
import {chargedMoveReady} from './moves/mechanics/charged-move';
import {areaMoves,areaTargets,validAreaPoint,directionalArea} from './area-moves';
import { battlefieldDistance,battleMoveRange,battleMoveTiming,moveBlockedByRecharge,escapeStringShot,standCost,standFromProne,clearMud,escapeWeb,clearBinding } from './battle';
import { tacticalRoutes,routeCandidates,tacticalRoute,tacticalAction,tacticalReactionMoves,type TerrainMap } from './tactical-prototype';
import { tacticalCover,coverBonus } from './targeting';
import { statusRestrictions } from './status-rules';
import { moveEffectiveness } from './immunity-effects';
import { prototypeAction } from './prototype';
import type { EncounterState,Position,PokemonCombatant } from './types';
import type { GameDataRegistry } from '../data/registry';
export type Difficulty='easy'|'normal'|'hard';
type AttackOption={moveId:string;targetId:string;areaPoint?:Position;damageTypeChoice?:'fighting'|'flying';score:number};
type Bounds={minX:number;maxX:number;minY:number;maxY:number};
export type Decision={kind:'move';path:Position[];reason:string}|{kind:'attack';moveId:string;targetId:string;areaPoint?:Position;damageTypeChoice?:'fighting'|'flying';defensiveTypeChoice?:import('../data/types').ElementalType;reason:string}|{kind:'dodge'|'end'|'escape-strings'|'stand'|'clear-mud'|'escape-web'|'remove-web'|'warm-up'|'remove-threads';reason:string};
export function decideEnemy(s:EncounterState,r:GameDataRegistry,id:string,terrain:TerrainMap,bounds:Bounds,difficulty:Difficulty):Decision {
 const a=s.combatants.find(c=>c.id===id);const end:Decision={kind:'end',reason:'No remaining usable action'};
 const canSnoreWhileAsleep=a?.kind==='pokemon'&&a.volatile.some(effect=>effect.kind==='asleep')&&a.pokemon.learnedMoves.some(move=>move.moveId==='snore')&&a.nonvolatile?.kind!=='frozen'&&!a.paralysisBlocked&&!a.modifiers?.some(effect=>effect.kind==='slack-off');
 if(s.status!=='active'||!s.turn||a?.kind!=='pokemon'||a.currentHP<=0||!s.initiative[s.turn.slotIndex].combatantIds.includes(id)||(!s.turn.resources.actionAvailable&&!s.turn.resources.bonusActionAvailable)||a.actionForfeited||statusRestrictions(a).incapacitated&&!canSnoreWhileAsleep)return end;
 if(a.modifiers?.some(m=>m.kind==='prone')&&standCost(s,a)>0&&standCost(s,a)<=(s.turn.movementRemaining[id]??0))return {kind:'stand',reason:'Stand from prone'};
 if(s.turn.resources.actionAvailable){const action=bindingActions.find(action=>a.modifiers?.some(m=>m.kind===bindingKind(action)));if(action)return {kind:action,reason:bindingLabel(action)};}
 if(s.turn.resources.actionAvailable&&a.modifiers?.some(m=>m.kind==='spider-web'))return {kind:'escape-web',reason:'Escape web'};
 if(s.turn.resources.actionAvailable&&(a.modifiers??[]).filter(m=>m.kind==='mud-slap').length>=3)return {kind:'clear-mud',reason:'Clear severe mud penalty'};
 const targets=s.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId!==a.sideId);
 const moves=concentrating(a,'uproar')?[]:a.volatile.some(effect=>effect.kind==='asleep')?a.pokemon.learnedMoves.filter(m=>m.moveId==='snore'&&(!s.rules.trackPP||m.pp.kind!=='limited'||m.pp.remaining>0)).map(m=>m.moveId):[...a.pokemon.learnedMoves.filter(m=>!s.rules.trackPP||m.pp.kind!=='limited'||m.pp.remaining>0||chargedMoveReady(a,m.moveId)).map(m=>m.moveId),'struggle'];
 const size=r.getSpecies(a.pokemon.speciesId)?.size;
 const reach=size==='huge'||size==='gargantuan'?10:5;
 const options=(pos:Position|undefined):AttackOption[]=>s.combatants.filter((t):t is PokemonCombatant=>t.kind==='pokemon'&&t.currentHP>0&&t.deployment==='active').flatMap(t=>moves.flatMap(moveId=>{if(moveBlockedByRecharge(a,moveId)||!moveResourceAvailable(s.turn?.resources,battleMoveTiming(s,a,moveId,r.getMove(moveId)?.timing,t.id))||!battleMoveTargets(s,a,moveId,r).some(c=>c.id===t.id))return [];const support=supportMoves[moveId];if(moveRestriction(s,a,moveId,t.id,!support&&!['string-shot','growl','leer','tail-whip','sand-attack','charm','hypnosis','thunder-wave','supersonic','scary-face','fake-tears','metal-sound','sweet-scent','confide','grass-whistle','lovely-kiss','poison-powder','sleep-powder','sweet-kiss','glare','swagger','venom-drench','mean-look','spider-web','switcheroo','trick'].includes(moveId)))return [];if(support&&!areaMoves[moveId]&&a.sideId!==t.sideId||['switcheroo','trick'].includes(moveId)&&a.sideId===t.sideId)return [];const range=battleMoveRange(r,a,moveId);if(range===undefined)return [];const d=a.id===t.id?0:pos&&t.position?battlefieldDistance(pos,t.position):0;const cover=a.id!==t.id&&pos&&t.position?tacticalCover(s,pos,t.position):'none';const approach=moveApproach(moveId);if(s.rules.battlefield==='grid'&&(!pos||!t.position||d>range||(approach?attackApproachPath(s,{...a,position:pos},t,reach,approach)===null:cover==='full')))return [];const selectionRule=battleAreaSelectionRule(s,a,moveId);if(selectionRule){const rule=selectionRule;if(support?.effect==='zone'&&concentration(a))return [];
 if(rule.pointRange!==undefined&&s.rules.battlefield==='grid'){
  if(!pos)return [];
  return targets.flatMap(enemy=>{
   const point=enemy.position;
   if(!point||!validAreaPoint(s,pos,point,rule.pointRange!,directionalArea(rule)))return [];
   const affected=areaTargets(s,{...a,position:pos},rule,r,point);
   const score=affected.reduce((n,p)=>n+(p.sideId===a.sideId?-5:5),0);
   return score>0?[{moveId,targetId:rule.explosion?enemy.id:a.id,areaPoint:point,score}]:[];
  });
 }
 const affected=areaTargets(s,{...a,position:pos},rule,r);const score=rule.cure?affected.filter(p=>p.nonvolatile||p.volatile.length).length*6:affected.reduce((n,p)=>n+(p.sideId===a.sideId?-5:5),0);return score>0?[{moveId,targetId:t.id,score}]:[];}if(support){const fraction=(t.maximumHP-t.currentHP)/t.maximumHP;const needsCure=support.effect==='refresh'?['burned','poisoned','paralyzed'].includes(t.nonvolatile?.kind??''):support.effect==='purify'&&(!!t.nonvolatile||t.volatile.length>0);const score=support.effect==='concentration'?(concentration(a)?0:moveId==='uproar'&&targets.some(t=>!a.position||!t.position||battlefieldDistance(a.position,t.position)<=30)?6:moveId==='aqua-ring'&&fraction>=0.35?5:0):moveId==='work-up'&&!a.modifiers?.some(m=>m.kind==='work-up')&&(s.turn?.resources.actionAvailable||a.workUpActivity)?8:moveId==='acupressure'&&!a.modifiers?.some(m=>m.kind==='acupressure')?2.4:['conversion','camouflage'].includes(moveId)&&!a.modifiers?.some(m=>m.kind==='defensive-type-shift')?4:support.effect==='defense'?(moveId==='harden'&&!a.modifiers?.some(m=>m.kind==='harden')?8:0):support.heal?(fraction>=0.45?6+fraction:0):needsCure?7:support.effect==='howl'||support.effect==='focus-energy'?((a.modifiers??[]).some(m=>m.kind===support.effect)?0:2.4):0;return score>0?[{moveId,targetId:t.id,score}]:[];}if(moveId==='pollen-puff'&&t.sideId===a.sideId){const fraction=(t.maximumHP-t.currentHP)/t.maximumHP;const score=fraction>0?7+fraction*4:0;return score>0?[{moveId,targetId:t.id,score}]:[];}const def=r.getMove(moveId);const species=r.getSpecies(t.pokemon.speciesId);const status=['growl','leer','tail-whip','string-shot'].includes(moveId);const mult=def?.typing.kind==='fixed'&&species?moveEffectiveness(s,{...a,position:pos},t,def.typing.type,species,r):1;const base=moveId==='struggle'?2:status?((t.modifiers??[]).some(m=>m.kind===moveId)?0.2:2.5):moveId==='wing-attack'?5.5:moveId==='cut'?4.5:3.5;const score=difficulty==='easy'?(status?1:moveId==='struggle'?0:3):base*mult-(status?0:coverBonus(cover)*0.3)+(difficulty==='hard'&&!status?Math.max(0,1-t.currentHP/t.maximumHP)*2:0);return [{moveId,targetId:t.id,score}];})).sort((x,y)=>y.score-x.score||x.moveId.localeCompare(y.moveId)||x.targetId.localeCompare(y.targetId));
 const now=options(a.position)[0];
 if(s.turn.resources.actionAvailable&&statusRestrictions(a).restrained&&a.modifiers?.some(m=>m.kind==='string-shot')&&!now)return {kind:'escape-strings',reason:'Escape restraining strings'};
 if(s.turn.resources.actionAvailable&&s.rules.battlefield==='grid'&&a.position&&targets.length){let best:{path:Position[];score:number}|undefined;for(const route of tacticalRoutes(s,id,terrain,bounds).values()){if(routeCandidates(s,r,id,route.path).length)continue;const pos=route.path[route.path.length-1];const attack=options(pos)[0];const nearest=Math.min(...targets.map(t=>t.position?battlefieldDistance(pos,t.position):Infinity));const before=Math.min(...targets.map(t=>t.position?battlefieldDistance(a.position!,t.position):Infinity));const score=attack?attack.score-route.cost*0.025:!now&&nearest<before?-10-nearest-route.cost*0.025:-Infinity;if(Number.isFinite(score)&&(!best||score>best.score))best={path:route.path,score};}if(best&&(!now||best.score>now.score+0.1))return {kind:'move',path:best.path,reason:'Reposition toward a legal attack without provoking reactions'};}
 if(now)return {kind:'attack',moveId:now.moveId,targetId:now.targetId,...(now.areaPoint?{areaPoint:now.areaPoint}:{}),...(now.damageTypeChoice?{damageTypeChoice:now.damageTypeChoice}:now.moveId==='flying-press'?{damageTypeChoice:'fighting' as const}:{}) ,...(now.moveId==='conversion'&&a.kind==='pokemon'?(()=>{const typing=a.pokemon.learnedMoves.map(m=>r.getMove(m.moveId)?.typing).find(t=>t?.kind==='fixed'&&t.type!=='typeless');return typing?.kind==='fixed'?{defensiveTypeChoice:typing.type as import('../data/types').ElementalType}:{}})():{}),...(now.moveId==='camouflage'&&a.kind==='pokemon'?{defensiveTypeChoice:r.getSpecies(a.pokemon.speciesId)?.types[0]}:{}),reason:`${a.name??id} chose ${now.moveId} against ${s.combatants.find(t=>t.id===now.targetId)?.name??now.targetId}: highest available tactical score ${now.score.toFixed(2)} (${difficulty})`};
 return targets.length&&s.turn.resources.actionAvailable?{kind:'dodge',reason:'No legal attack; defend'}:end;
}
export function executeEnemy(s:EncounterState,r:GameDataRegistry,id:string,terrain:TerrainMap,d:Decision,selectMoveReaction?:SelectMoveReaction){const result=d.kind==='move'?tacticalRoute(s,r,id,d.path,terrain,'walking',[],false,true,selectMoveReaction):d.kind==='attack'?prototypeAction(s,r,d.moveId,id,d.targetId,true,undefined,d.areaPoint,selectMoveReaction,undefined,d.damageTypeChoice,d.defensiveTypeChoice):d.kind==='escape-strings'?escapeStringShot(s,r,id):d.kind==='stand'?standFromProne(s,id):d.kind==='clear-mud'?clearMud(s,id):d.kind==='escape-web'?escapeWeb(s,r,id):d.kind==='remove-web'||d.kind==='warm-up'||d.kind==='remove-threads'?clearBinding(s,id,d.kind):d.kind==='dodge'?tacticalAction(s,id,'dodge'):prototypeAction(s,r,undefined,id,undefined,true,undefined,undefined,selectMoveReaction);return {...result,message:`AI: ${d.reason} | ${result.message}`};}

// Only automated enemy Pokémon may resolve reactions without a human decision.
export function planReactions(s:EncounterState,r:GameDataRegistry,moverId:string,candidates:readonly string[],dmMode:string|undefined,enabled:boolean,difficulty:Difficulty){
 const automatic:{actorId:string;moveId:string}[]=[];const manual:string[]=[];
 const mover=s.combatants.find(c=>c.id===moverId);
 for(const id of candidates){const c=s.combatants.find(x=>x.id===id);if(!enabled||dmMode!=='automated'||s.rules.rollMode==='manual'||c?.kind!=='pokemon'||c.sideId!=='side-1'||mover?.kind!=='pokemon'){manual.push(id);continue;}
 const moves=tacticalReactionMoves(s,r,id);const species=r.getSpecies(mover.pokemon.speciesId);const score=(m:string)=>{const def=r.getMove(m);return (m==='struggle'?0:3)*(difficulty!=='easy'&&def?.typing.kind==='fixed'&&species?moveEffectiveness(s,c,mover,def.typing.type,species,r):1);};
 const move=[...moves].sort((a,b)=>score(b)-score(a)||a.localeCompare(b))[0];if(move)automatic.push({actorId:id,moveId:move});
 }return {automatic,manual};
}
