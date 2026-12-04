import {cleanHelpingHand} from '../helping-hand';
import {normalizeConcentration,concentration,cancelConcentration,stopConcentration} from '../concentration';
import type { GameDataRegistry } from '../../data/registry';
import { decideEnemy, planReactions, type Difficulty } from '../combat-ai';
import { spendTurnResource } from '../encounter';
import { setEnvironment } from '../environment';
import { manualPrototype } from '../manual-prototype';
import { generatedPokemon } from '../persistent-combat';
import type { LifecycleAction } from '../persistent-lifecycle';
import {healBlockRecovery,PendingMoveReaction,type SelectMoveReaction} from '../move-reactions';
import { prototypeAction } from '../prototype';
import { withDice,restoreRandom,diceOwner } from '../random';
import {rollD20} from '../d20';
import {releaseBindings} from '../moves/mechanics/bindings';
import {clearAcupressure} from '../advanced-modifiers';
import {battlefieldDistance,escapeStringShot,standFromProne,clearMud,escapeWeb,clearBinding} from '../battle';
import {captureDifficulty} from '../handbook-capture';
import {embargoActive} from '../item-suppression';
import {medicineHealing,medicines,medicineNames} from '../shop-items';
import {captureAdvantage} from '../capture-status';
import { rosterCombatant, type RosterEntry } from '../roster-prototype';
import {batonPass} from '../baton-pass';
import {switchReactions} from '../switch-reactions';
import {applySwitchEntryEffects} from '../switch-entry-effects';
import { statusRestrictions } from '../status-rules';
import { routeCandidates, tacticalAction, tacticalRoute, type TerrainMap } from '../tactical-prototype';
import type { EncounterState, Position } from '../types';
import { activeCapacity, boardPosition, deployed, legalPlacement, replacementPositions, samePosition, setupPosition, v2Bounds, validatePolicies } from './placement';
import { assertPokemon, readV2Snapshot, validateTerrain } from './snapshot';
import { beginAfterYou,battleView, finishTurn, reservesFor, resolvedState, rollEntry, settleTurn, startV2 } from './turns';
import type { V2Command, V2Encounter, V2Events, V2Pokemon, V2Team } from './types';
import { isV2ReactionTrigger } from './types';

type Registration = RosterEntry & {memberId:string};
type Context = {
  registry: GameDataRegistry;
  roster?: readonly Registration[];
  automated?: boolean;
  selectMoveReaction?:SelectMoveReaction;
  difficulty?: Difficulty;
  potion?:{trainerId:string};
  capture?:{trainerId:string;trainerLevel:number;modifier:number};
};
type EntryEvent = V2Events['entries'][number];

function setupOnly(state: V2Encounter) {
  if (state.status !== 'setup') throw Error('Setup only');
}

function findActor(state: V2Encounter, id: string) {
  const actor = state.combatants.find(candidate => candidate.id === id);
  if (!actor) throw Error('Unknown Pokémon');
  return actor;
}

function changedActor(state: V2Encounter, actor: V2Pokemon): V2Encounter {
  return {...state,combatants:state.combatants.map(candidate => candidate.id === actor.id ? actor : candidate)};
}

function register(state: V2Encounter, c: Extract<V2Command,{action:'register'}>, context: Context): V2Encounter {
  setupOnly(state);
  if (c.side === 0 && c.selection.kind === 'roster') {
    const pokemonId = c.selection.pokemonId;
    const row = context.roster?.find(candidate => candidate.id === pokemonId);
    if (!row?.memberId || !row.trainerId) throw Error('Campaign roster Pokémon unavailable');
    if (state.combatants.some(actor => actor.id === row.id)) throw Error('Duplicate Pokémon');
    const existing = state.teams.find(team => team.id === row.trainerId);
    if (existing && existing.memberId !== row.memberId) throw Error('Team ownership mismatch');
    if (state.combatants.filter(actor => actor.teamId === row.trainerId).length >= 6) throw Error('Travelling team exceeds six Pokémon');
    const position = c.reserve ? undefined : setupPosition(state,'side-0');
    if (!c.reserve && !position) throw Error('No legal starting position');
    const {trainerId:_,...pokemon} = rosterCombatant(row,context.registry,'side-0',0);
    const actor: V2Pokemon = {...pokemon,sideId:'side-0',teamId:row.trainerId,position,deployment:c.reserve?'recalled':'active'};
    if (deployed(actor) && !activeCapacity(state,actor)) throw Error('Encounter deployment limit reached');
    assertPokemon(actor);
    const team: V2Team = {id:row.trainerId,memberId:row.memberId,trainerName:row.trainerName,sideId:'side-0'};
    return {...state,combatants:[...state.combatants,actor],teams:existing?state.teams:[...state.teams,team]};
  }
  if (c.side !== 1 || c.selection.kind !== 'species' || c.reserve) throw Error('Invalid registration');
  const position = setupPosition(state,'side-1');
  if (!position) throw Error('No legal starting position');
  const id = `generated-1-${state.nextOpponentId}`;
  const {trainerId:_,...pokemon} = generatedPokemon(context.registry,c.selection.speciesId,id,'side-1',position);
  const actor: V2Pokemon = {...pokemon,sideId:'side-1'};
  if (!activeCapacity(state,actor)) throw Error('Encounter deployment limit reached');
  return {...state,combatants:[...state.combatants,actor],nextOpponentId:state.nextOpponentId+1};
}

function editSetup(state: V2Encounter,c: Extract<V2Command,{action:'deploy-setup'|'remove-setup'|'place'|'map'|'encounter-policy'}>): V2Encounter {
  setupOnly(state);
  switch (c.action) {
    case 'remove-setup': {
      findActor(state,c.actorId);
      const combatants = state.combatants.filter(actor => actor.id !== c.actorId);
      return {...state,combatants,teams:state.teams.filter(team => combatants.some(actor => actor.teamId === team.id))};
    }
    case 'deploy-setup': {
      const actor = findActor(state,c.actorId);
      if (!actor.teamId || (actor.deployment === 'recalled') === c.reserve) throw Error('Deployment unavailable');
      if (c.reserve) return changedActor(state,{...actor,deployment:'recalled',position:undefined});
      const position = setupPosition(state,actor.sideId);
      if (!position || !activeCapacity(state,actor)) throw Error('No legal deployment');
      return changedActor(state,{...actor,deployment:'active',position});
    }
    case 'place': {
      const actor = findActor(state,c.actorId);
      if (!deployed(actor) || !legalPlacement(state,c.position,actor.id)) throw Error('Invalid placement');
      return changedActor(state,{...actor,position:{...c.position}});
    }
    case 'map': {
      validateTerrain(c.terrain);
      const next = {...state,battlefieldTerrain:{...c.terrain}};
      if (next.combatants.some(actor => deployed(actor) && !legalPlacement(next,actor.position!,actor.id))) throw Error('Terrain blocks a starting position');
      return next;
    }
    case 'encounter-policy': {
      const policies = {...state.policies,...c.policies};
      validatePolicies(policies);
      const next = {...state,policies:structuredClone(policies)};
      if (next.combatants.some(actor => deployed(actor) && !activeCapacity(next,actor))) throw Error('Encounter deployment limit reached');
      return next;
    }
  }
}

function currentActor(state: V2Encounter,id: string,freeFutureSight=false) {
  if (state.status !== 'active' || !state.turn || state.initiative[state.turn.slotIndex]?.id !== id&&!freeFutureSight) throw Error('Pokémon is not in its turn');
  const actor = findActor(state,id);
  if (!deployed(actor)) throw Error('Pokémon unavailable');
  return actor;
}

function escapeWildBattle(state:V2Encounter,c:Extract<V2Command,{action:'escape'}>,context:Context){
  if(state.kind!=='wild')throw Error('Wild battle escape unavailable');
  const actor=currentActor(state,c.actorId);
  if(actor.sideId!=='side-0')throw Error('Only the player side can escape a wild battle');
  const successes=state.combatants.filter(p=>p.sideId==='side-0'&&p.wildEscapeCredit).length;
  if(successes<3)throw Error(`Wild escape requires 3 group successes (${successes}/3)`);
  const paid=payAction(state,actor);
  const departure=switchReactions(battleView(paid),actor.id,'escape',context.registry,context.selectMoveReaction,state.round);
  const next=resolvedState(paid,departure.state);
  const escaping=findActor(next,actor.id);
  if(departure.blocked||escaping.currentHP<=0)return {state:next,message:departure.blocked?'Block prevented the party from escaping':'Escape was interrupted'};
  return {state:{...next,status:'completed' as const,result:{kind:'terminated' as const,winner:null},combatants:next.combatants.map(stopConcentration),turn:undefined,pendingReplacements:[],pendingMoveReaction:undefined,reactionAvailable:{}},message:'The party escaped the wild encounter'};
}

function payAction(state: V2Encounter,actor: V2Pokemon) {
  if (actor.actionForfeited || statusRestrictions(actor).incapacitated) throw Error('Action unavailable');
  const view = battleView(state);
  return resolvedState(state,spendTurnResource(view,view.version,actor.id,'action'));
}

function activate(state: V2Encounter,incoming: V2Pokemon,position: Position,entries: EntryEvent[]) {
  const candidates=state.combatants.filter(actor=>actor.teamId===incoming.teamId&&actor.sideId===incoming.sideId);
  const handoff=applySwitchEntryEffects(incoming,candidates);
  const actor: V2Pokemon = {...handoff.incoming as V2Pokemon,deployment:'active',position:{...position},enteredTurn:(state.turnNumber??0)+1};
  const prepared={...state,combatants:state.combatants.map(c=>c.id===handoff.sourceId?{...c,modifiers:c.modifiers?.filter(m=>m!==handoff.effect)}:c.id===actor.id?actor:c)};
  return rollEntry({...prepared,reactionAvailable:{...prepared.reactionAvailable,[actor.id]:false}},actor,state.round+1,entries);
}

function recall(state: V2Encounter,actor: V2Pokemon): V2Encounter {
  return changedActor({...state,reactionAvailable:{...state.reactionAvailable,[actor.id]:false}},
    {...clearAcupressure(actor.modifiers?.some(m=>m.kind==='toxic-thread')?releaseBindings(actor,['toxic-thread']):actor),workUpActivity:false,...(actor.usedMoveIds?{usedMoveIds:[]}:{}),deployment:'recalled',position:undefined,dodging:false,...(actor.modifiers?{modifiers:actor.modifiers.filter(m=>!m.expiresOnTurn)}:{})});
}

function teamReserve(state: V2Encounter,actor: V2Pokemon,id: string) {
  const reserve = reservesFor(state,actor).find(candidate => candidate.id === id);
  if (!reserve) throw Error('Eligible reserve required from the same team');
  return reserve;
}

function switchPokemon(state: V2Encounter,c: Extract<V2Command,{action:'switch'}>,context: Context,entries: EntryEvent[]) {
  const outgoing = currentActor(state,c.actorId);
  if(outgoing.modifiers?.some(m=>m.kind==='slack-off'))throw Error('Slack Off prevents switching');
  if(outgoing.modifiers?.some(m=>m.kind==='ingrain'))throw Error('Ingrain prevents switching');
  if(outgoing.modifiers?.some(m=>m.kind==='anchor'||m.kind==='switch-lock'||m.kind==='mean-look'||m.kind==='spider-web'||m.kind==='memento'))throw Error('Trapped Pok?mon cannot switch');
  const incoming = teamReserve(state,outgoing,c.incomingId);
  const position = outgoing.position!;
  if (!legalPlacement(state,position,outgoing.id) || !activeCapacity(state,incoming,outgoing.id)) throw Error('Outgoing position cannot accept a reserve');
  const paid=payAction(state,outgoing);
  const departure=switchReactions(battleView(paid),outgoing.id,'departure',context.registry,context.selectMoveReaction);
  const resolved=resolvedState(paid,departure.state);
  if(departure.blocked||findActor(resolved,outgoing.id).currentHP<=0)return resolved;
  const finished=finishTurn(resolved,outgoing.id,context.registry,context.selectMoveReaction);
  if(findActor(finished,outgoing.id).currentHP<=0)return finished;
  const activated=activate(recall(finished,findActor(finished,outgoing.id)),findActor(finished,incoming.id),position,entries);
  return resolvedState(activated,switchReactions(battleView(activated),incoming.id,'entry',context.registry,context.selectMoveReaction,activated.round).state);
}

function replaceFainted(state: V2Encounter,c: Extract<V2Command,{action:'replace-fainted'}>,context: Context,entries: EntryEvent[]) {
  if (!state.pendingReplacements.includes(c.outgoingId)) throw Error('No pending replacement');
  const outgoing = findActor(state,c.outgoingId);
  const incoming = teamReserve(state,outgoing,c.incomingId);
  const positions = replacementPositions(state,outgoing,incoming);
  if (!positions.length) throw Error('No legal replacement position; replacement remains pending');
  const position = c.position ?? (context.automated || samePosition(outgoing.position,positions[0]) ? positions[0] : undefined);
  if (!position || !positions.some(option => samePosition(option,position))) throw Error('Select an eligible replacement position');
  const activated=activate(recall(state,outgoing),incoming,position,entries);
  return resolvedState(activated,switchReactions(battleView(activated),incoming.id,'entry',context.registry,context.selectMoveReaction,activated.round).state);
}

function deployAdditional(state: V2Encounter,c: Extract<V2Command,{action:'deploy'}>,entries: EntryEvent[]) {
  if (!state.policies.allowAdditionalDeployment) throw Error('Additional deployment is disabled');
  const actor = currentActor(state,c.actorId);
  const incoming = teamReserve(state,actor,c.incomingId);
  if (!legalPlacement(state,c.position) || !activeCapacity(state,incoming)
    || !state.policies.spawnCells[actor.sideId]?.some(position => samePosition(position,c.position))) throw Error('Invalid spawn position or deployment limit');
  return activate(payAction(state,actor),incoming,c.position,entries);
}

/** Resolve move switch requests in the move transaction, pausing for eligible
 * player reserve choices without charging a second action.
 */
function resolveMoveSwitches(state:V2Encounter,context:Context,entries:EntryEvent[]):V2Encounter{
 let next=state;
 const requests=state.combatants.flatMap(p=>p.moveSwitchRequest?[p.moveSwitchRequest]:[]);
 next={...next,combatants:next.combatants.map(p=>{if(!p.moveSwitchRequest)return p;const {moveSwitchRequest:_,...rest}=p;return rest;})};
 const selectable=requests.filter(request=>{const outgoing=next.combatants.find(p=>p.id===request.targetId);return !!outgoing&&outgoing.deployment==='active'&&outgoing.currentHP>0&&!!outgoing.position&&reservesFor(next,outgoing).some(p=>activeCapacity(next,p,outgoing.id)&&legalPlacement(next,outgoing.position!,outgoing.id));});
 const pendingTargets=new Set(selectable.map(request=>request.targetId));
 for(const request of requests){
  if(pendingTargets.has(request.targetId))continue;
  const outgoing=next.combatants.find(p=>p.id===request.targetId);
  if(!outgoing||outgoing.deployment!=='active'||outgoing.currentHP<=0||!outgoing.position)continue;
  if(request.kind!=='forced'&&outgoing.modifiers?.some(m=>['slack-off','ingrain','anchor','switch-lock','mean-look','spider-web','memento'].includes(m.kind)))continue;
  const incoming=reservesFor(next,outgoing).sort((a,b)=>a.id.localeCompare(b.id)).find(p=>activeCapacity(next,p,outgoing.id)&&legalPlacement(next,outgoing.position!,outgoing.id));
  if(!incoming){
   if(request.kind==='forced'&&next.kind==='wild'&&outgoing.sideId==='side-1'){
    next=resolvedState(next,switchReactions(battleView(next),outgoing.id,'wild-flee',context.registry,context.selectMoveReaction,next.round).state);
    const fleeing=findActor(next,outgoing.id);
    if(fleeing.currentHP>0){
     next=recall(next,fleeing);
     next={...next,concentrationEvents:[...(next.concentrationEvents??[]),fleeing.name+' fled the wild encounter']};
     if(!next.combatants.some(actor=>actor.sideId==='side-1'&&deployed(actor)))next={...next,status:'completed',result:{kind:'terminated',winner:null},combatants:next.combatants.map(stopConcentration),turn:undefined,pendingReplacements:[],pendingMoveReaction:undefined,reactionAvailable:{}};
    }
   }
   continue;
  }
  const departure=switchReactions(battleView(next),outgoing.id,'departure',context.registry,context.selectMoveReaction,next.round);
  next=resolvedState(next,departure.state);
  const after=findActor(next,outgoing.id);
  if(departure.blocked||after.currentHP<=0)continue;
  const currentId=next.turn&&next.initiative[next.turn.slotIndex]?.id;
  if(currentId===outgoing.id)next=finishTurn(next,outgoing.id,context.registry,context.selectMoveReaction);
  const finished=findActor(next,outgoing.id);
  if(finished.currentHP<=0)continue;
  if(request.kind==='baton'){
   const [left,arrived]=batonPass(finished,findActor(next,incoming.id),next.round);
   next={...next,combatants:next.combatants.map(p=>p.id===left.id?left:p.id===arrived.id?arrived:p)};
  }
  next=activate(recall(next,findActor(next,finished.id)),findActor(next,incoming.id),outgoing.position,entries);
  next=resolvedState(next,switchReactions(battleView(next),incoming.id,'entry',context.registry,context.selectMoveReaction,next.round).state);
  next={...next,concentrationEvents:[...(next.concentrationEvents??[]),outgoing.name+' switched to '+incoming.name+' from a move effect']};
 }
 if(selectable.length)next={...next,pendingMoveSwitches:[...(next.pendingMoveSwitches??[]),...selectable]};
 return next;
}

function resolveSelectedMoveSwitch(state:V2Encounter,c:Extract<V2Command,{action:'resolve-move-switch'}>,context:Context,entries:EntryEvent[]):V2Encounter{
 const request=state.pendingMoveSwitches?.[0];
 if(!request||request.targetId!==c.outgoingId)throw Error('No matching move replacement decision');
 const outgoing=findActor(state,request.targetId);
 let next:V2Encounter={...state,pendingMoveSwitches:state.pendingMoveSwitches!.slice(1)};
 if(c.incomingId!==undefined){
  const incoming=teamReserve(next,outgoing,c.incomingId);
  if(outgoing.currentHP<=0||outgoing.deployment!=='active'||!outgoing.position||!activeCapacity(next,incoming,outgoing.id)||!legalPlacement(next,outgoing.position,outgoing.id))throw Error('Move replacement is no longer available');
  const departure=switchReactions(battleView(next),outgoing.id,'departure',context.registry,context.selectMoveReaction,next.round);
  next=resolvedState(next,departure.state);
  if(!departure.blocked&&findActor(next,outgoing.id).currentHP>0){
   const selected=findActor(next,incoming.id);
   if(selected.deployment!=='recalled'||selected.currentHP<=0||!activeCapacity(next,selected,outgoing.id)||!legalPlacement(next,outgoing.position!,outgoing.id))throw Error('Move replacement is no longer available');
   const currentId=next.turn&&next.initiative[next.turn.slotIndex]?.id;
   if(currentId===outgoing.id)next=finishTurn(next,outgoing.id,context.registry,context.selectMoveReaction);
   let after=findActor(next,outgoing.id);
   if(after.currentHP>0){
    let arrived=selected;
    if(request.kind==='baton'){const pair=batonPass(after,arrived,next.round);next={...next,combatants:next.combatants.map(p=>p.id===pair[0].id?pair[0]:p.id===pair[1].id?pair[1]:p)};after=pair[0];arrived=pair[1];}
    next=activate(recall(next,after),arrived,after.position!,entries);
    next=resolvedState(next,switchReactions(battleView(next),arrived.id,'entry',context.registry,context.selectMoveReaction,next.round).state);
    next={...next,concentrationEvents:[...(next.concentrationEvents??[]),after.name+' switched to '+arrived.name+' from a move effect']};
   }
  }
 }
 return next;
}
function resolvePokemonCommand(state:V2Encounter,c:Extract<V2Command,{action:'attack'|'move'|'ai'|'end-turn'|'dash'|'dodge'|'disengage'|'ruling'|'escape-strings'|'end-concentration'|'stand'|'clear-mud'|'escape-web'|'remove-web'|'warm-up'|'remove-threads'}>,
  context:Context,entries:EntryEvent[]): {state:V2Encounter;message:string;attackBreakdown?:import('../attack-breakdown').AttackBreakdown} {
  const futureSightFree= c.action==='attack'&&c.moveId==='future-sight'&&state.combatants.some(p=>p.id===c.actorId&&p.kind==='pokemon'&&p.modifiers?.some(m=>m.kind==='move-charge'&&m.moveId==='future-sight'&&m.amount===1));
  const actor = currentActor(state,c.actorId,futureSightFree);
  const view = battleView(state);
  const terrain = (state.battlefieldTerrain ?? {}) as TerrainMap;
  const registry = context.registry;
  let effect: {state:EncounterState;message:string;attackBreakdown?:import('../attack-breakdown').AttackBreakdown;targetResults?:import('../attack-breakdown').MoveTargetResolution[]};
  switch (c.action) {
    case 'end-turn': return {state:finishTurn(state,actor.id,registry,context.selectMoveReaction),message:`${actor.name} ended its turn`};
    case 'attack':
      findActor(state,c.targetId);
      effect = prototypeAction(view,registry,c.moveId,actor.id,c.targetId,false,c.buffChoice,c.areaPoint,context.selectMoveReaction,c.targetIds,c.damageTypeChoice,c.defensiveTypeChoice);
      break;
    case 'end-concentration': effect=cancelConcentration(view,actor.id);break;
    case 'escape-strings': effect=escapeStringShot(view,registry,actor.id);break;
    case 'stand': effect=standFromProne(view,actor.id);break;
    case 'clear-mud': effect=clearMud(view,actor.id);break;
    case 'remove-web': case 'warm-up': case 'remove-threads': effect=clearBinding(view,actor.id,c.action);break;
    case 'escape-web': effect=escapeWeb(view,registry,actor.id);break;
    case 'ruling': effect = manualPrototype(view,c.actorId,c.targetId,c.moveId,c.amount,c.reason,false); break;
    case 'move': {
      if (c.path.some(position => !boardPosition(position,60))) throw Error('Outside battlefield');
      const planned = context.automated && actor.sideId === 'side-0'
        ? planReactions(view,registry,actor.id,routeCandidates(view,registry,actor.id,c.path),'automated',true,context.difficulty??'normal')
        : undefined;
      effect = tacticalRoute(view,registry,actor.id,c.path,terrain,c.mode??'walking',planned?.automatic??c.reactions??[],
        planned ? planned.manual.length===0 : c.decline??false,false,context.selectMoveReaction);
      break;
    }
    case 'ai': {
      if (!context.automated || actor.sideId !== 'side-1') throw Error('AI actor unavailable');
      const difficulty = state.difficultyOverride && state.difficultyOverride !== 'campaign' ? state.difficultyOverride : context.difficulty ?? 'normal';
      const decision = decideEnemy(view,registry,actor.id,terrain,v2Bounds,difficulty);
      if (decision.kind === 'end') return {state:finishTurn(state,actor.id,registry,context.selectMoveReaction),message:`AI: ${decision.reason}`};
      effect = decision.kind === 'move' ? tacticalRoute(view,registry,actor.id,decision.path,terrain,'walking',[],false,false,context.selectMoveReaction)
        : decision.kind === 'attack' ? prototypeAction(view,registry,decision.moveId,actor.id,decision.targetId,false,undefined,decision.areaPoint,context.selectMoveReaction,undefined,decision.damageTypeChoice,decision.defensiveTypeChoice)
        : decision.kind==='escape-strings'?escapeStringShot(view,registry,actor.id):decision.kind==='stand'?standFromProne(view,actor.id):decision.kind==='clear-mud'?clearMud(view,actor.id):decision.kind==='escape-web'?escapeWeb(view,registry,actor.id):decision.kind==='remove-web'||decision.kind==='warm-up'||decision.kind==='remove-threads'?clearBinding(view,actor.id,decision.kind):tacticalAction(view,actor.id,'dodge');
      return {...effect,state:beginAfterYou(resolveMoveSwitches(resolvedState(state,effect.state),context,entries),registry,context.selectMoveReaction),message:`AI: ${decision.reason} | ${effect.message}`};
    }
    default: effect = tacticalAction(view,actor.id,c.action);
  }
  return {...effect,state:beginAfterYou(resolveMoveSwitches(resolvedState(state,effect.state),context,entries),registry,context.selectMoveReaction)};
}

function resolve(state: V2Encounter,c: V2Command,context: Context,entries: EntryEvent[]) {
  if (state.status === 'completed' || state.status === 'paused') throw Error('Combat command unavailable');
  switch (c.action) {
    case 'register': return {state:register(state,c,context),message:'Pokémon registered'};
    case 'remove-setup': case 'deploy-setup': case 'place': case 'map': case 'encounter-policy':
      return {state:editSetup(state,c),message:'Preparation updated'};
    case 'start':
      setupOnly(state);
      if (state.combatants.some(actor => deployed(actor) && !legalPlacement(state,actor.position!,actor.id))) throw Error('Invalid starting placement');
      return {state:startV2(state,entries),message:'Battle started'};
    case 'switch': {const switched=switchPokemon(state,c,context,entries);return {state:switched,message:findActor(switched,c.incomingId).deployment==='active'?'Pokémon switched':'Switch interrupted'};}
    case 'replace-fainted': return {state:replaceFainted(state,c,context,entries),message:'Fainted Pokémon replaced'};
    case 'resolve-move-switch': return {state:resolveSelectedMoveSwitch(state,c,context,entries),message:c.incomingId?'Move replacement selected':'Move replacement declined'};
    case 'decline-replacement':
      if (!state.pendingReplacements.includes(c.outgoingId)) throw Error('No pending replacement');
      return {state:recall(state,findActor(state,c.outgoingId)),message:'Replacement declined'};
    case 'deploy': return {state:deployAdditional(state,c,entries),message:'Pokémon deployed'};
    case 'configure':
      return {state:{...state,difficultyOverride:c.difficulty??state.difficultyOverride,
        hybridDice:c.dice===undefined?state.hybridDice:c.dice==='hybrid',
        rules:{...state.rules,rollMode:c.dice===undefined?state.rules.rollMode:c.dice==='digital'?'digital' as const:'manual' as const}},message:'Battle settings updated'};
    case 'environment': {
      let view = battleView(state);
      if (c.weather !== undefined) view = setEnvironment(view,view.version,'weather',c.weather,c.rounds);
      if (c.terrain !== undefined) view = setEnvironment(view,view.version,'terrain',c.terrain,c.rounds);
      if (view.version === state.version) throw Error('No environment changes');
      return {state:resolvedState(state,view),message:'Environment updated'};
    }
    case 'escape': return escapeWildBattle(state,c,context);
    case 'attack': case 'move': case 'ai': case 'end-turn': case 'dash': case 'dodge': case 'disengage': case 'ruling': case 'escape-strings': case 'end-concentration': case 'stand': case 'clear-mud': case 'escape-web': case 'remove-web': case 'warm-up': case 'remove-threads':
      return resolvePokemonCommand(state,c,context,entries);
    default: throw Error('Unsupported v2 combat command');
  }
}

function requireRevision(state: V2Encounter, expectedVersion: number) {
  if (state.version !== expectedVersion) throw Error('Stale encounter version');
  if (state.version >= 2147483647) throw Error('Encounter revision limit reached');
}

/** The pure rules boundary. Persistent services authorize commands before calling it. */
export function applyV2Combat(input: V2Encounter, expectedVersion: number, requested: V2Command, context: Context,
  submittedFaces: readonly (number|null)[] = []) {
  const state = readV2Snapshot(input);
  requireRevision(state,expectedVersion);
  const pending=state.pendingMoveReaction;
  let command=requested;
  if(state.pendingMoveSwitches?.length&&requested.action!=='resolve-move-switch')throw Error('Resolve the pending move replacement first');
  const choices=[...(pending?.choices??[])];
  let faces=submittedFaces;
  if(requested.action==='move-reaction'){
    if(state.status!=='active'||!pending||requested.actorId!==pending.offer.actorId)throw Error('No reaction available for this Pokémon');
    if(requested.moveId&&!pending.offer.moveIds.some(id=>id===requested.moveId))throw Error('Invalid move reaction choice');
    choices.push({key:pending.offer.key,actorId:requested.actorId,moveId:requested.moveId});
    command=pending.command;
    faces=[...pending.faces,...submittedFaces];
  }else if(pending)throw Error('Resolve the pending move reaction first');
  const selectMoveReaction:SelectMoveReaction=offer=>{
    const choice=choices.find(choice=>choice.key===offer.key);
    if(choice)return choice.moveId;
    const reactor=findActor(state,offer.actorId);
    if(context.automated&&reactor.sideId==='side-1')return offer.moveIds[0];
    throw new PendingMoveReaction(offer);
  };
  const manual = state.rules.rollMode === 'manual';
  if (!manual && faces.length) throw Error('Manual rolls disabled');
  if (faces.includes(null) && !state.hybridDice) throw Error('Digital substitution disabled');
  if (manual && command.action === 'ai' && !state.hybridDice) throw Error('AI requires automatic dice');
  try{return withDice(faces,manual && command.action !== 'ai',() => {
    const entries: EntryEvent[] = [];
    const fresh={...state,pendingMoveReaction:undefined,...(state.concentrationEvents?{concentrationEvents:[]}:{})};const executionState = manual ? {...fresh,rules:{...state.rules,rollMode:'digital' as const}} : fresh;
    let capture:V2Events['capture'];
    let item:V2Events['item'];
    const result:{state:V2Encounter;message:string;attackBreakdown?:import('../attack-breakdown').AttackBreakdown;targetResults?:import('../attack-breakdown').MoveTargetResolution[]}=command.action==='use-potion'?(()=>{
      const actor=currentActor(executionState,command.actorId),target=findActor(executionState,command.targetId);
      if(!context.potion||actor.teamId!==context.potion.trainerId||target.teamId!==actor.teamId||actor.sideId!=='side-0'||target.sideId!==actor.sideId||!deployed(target)||!actor.position||!target.position||battlefieldDistance(actor.position,target.position)>5||target.currentHP<=0||target.currentHP>=target.maximumHP)throw Error('Select an injured conscious allied Pokemon within 5 ft');
      if(embargoActive(target))throw Error('Embargo prevents trainer items');
      if(target.modifiers?.some(m=>m.kind==='belly-drum-item-lock'))throw Error('Belly Drum prevents healing items this encounter');
      const spent=payAction(executionState,actor),random=restoreRandom(spent.rngState);
      const medicine=command.item??'potion',rule=medicines[medicine];
      const healed=medicineHealing(medicine,target.currentHP,target.maximumHP,diceOwner(actor.name,medicineNames[medicine]+' recovery',()=>Array.from({length:rule.healingDice},()=>random.nextInt(1,rule.healingSides))));
      const proposed=changedActor({...spent,rngState:random.snapshot()},{...target,currentHP:target.currentHP+healed});
      const recovered=resolvedState(proposed,healBlockRecovery(battleView(proposed),target.id,target.currentHP,selectMoveReaction,'item'));
      const actualHealing=Math.max(0,findActor(recovered,target.id).currentHP-target.currentHP);
      item={item:medicine,targetId:target.id,healed:actualHealing};
      return {state:recovered,message:actualHealing?target.name+' recovered '+actualHealing+' HP with '+medicineNames[medicine]+'.':target.name+' recovery was prevented.'};
    })():command.action==='capture'?(()=>{
      const actor=currentActor(executionState,command.actorId),target=findActor(executionState,command.targetId);
      if(!context.capture||executionState.kind!=='wild'||actor.sideId!=='side-0'||actor.teamId!==context.capture.trainerId||target.sideId!=='side-1'||!deployed(target))throw Error('Wild capture unavailable');
      if(!actor.position||!target.position||battlefieldDistance(actor.position,target.position)>60)throw Error('Target is outside capture range');
      // Status-afflicted targets are eligible, with handbook capture advantage.
      const species=context.registry.getSpecies(target.pokemon.speciesId);
      if(!species)throw Error('Unknown capture species');
      const dc=captureDifficulty({speciesRating:species.speciesRating,level:target.level,hp:target.currentHP,trainerLevel:context.capture.trainerLevel});
      if(dc===null)throw Error('Target cannot be caught at this trainer level');
      const spent=payAction(executionState,actor);
      const random=restoreRandom(spent.rngState);
      const roll=diceOwner(actor.name,'Capture check',()=>rollD20(context.capture!.modifier,random,captureAdvantage(target)?{advantage:['Target status condition']}:{} ));
      const success=roll.total>=dc;
      capture={targetId:target.id,ball:command.ball,dc,total:roll.total,success,advantage:roll.condition==='advantage'};
      const next={...spent,rngState:random.snapshot()};
      return {state:success?recall(next,target):next,message:success?target.name+' was caught! ('+roll.total+' / DC '+dc+')':target.name+' broke free! ('+roll.total+' / DC '+dc+')'};
    })():resolve(executionState,command,{...context,selectMoveReaction},entries);
    const cleaned=resolvedState(result.state,normalizeConcentration(battleView(result.state)));const advanced = cleaned.status === 'active' ? settleTurn(cleaned,context.registry,isV2ReactionTrigger(command)?selectMoveReaction:undefined) : cleaned;
    const rules = command.action === 'configure' && command.dice !== undefined ? advanced.rules : state.rules;
    const next = readV2Snapshot({...resolvedState(advanced,cleanHelpingHand(normalizeConcentration(battleView(advanced)))),rules,version:expectedVersion+1});
    const ended=state.combatants.filter(c=>concentration(c)&&!concentration(next.combatants.find(x=>x.id===c.id)!)).map(c=>c.name+' ended concentration');
    return {state:next,message:[result.message,...(next.concentrationEvents??[]),...ended].join(' | '),events:{entries,...(result.attackBreakdown?{attackBreakdown:result.attackBreakdown}:{}),...(result.targetResults?{targetResults:result.targetResults}:{}),...(capture?{capture}:{}),...(item?{item}:{})} satisfies V2Events};
  },(bonus,index)=>isV2ReactionTrigger(command)&&selectMoveReaction({key:bonus.key+':'+index,actorId:bonus.actorId,moveIds:['helping-hand'],optionalBonus:true,incomingMove:'Helping Hand bonus die'})==='helping-hand');}catch(error){
    if(!(error instanceof PendingMoveReaction)||!isV2ReactionTrigger(command))throw error;
    const next=readV2Snapshot({...state,version:expectedVersion+1,pendingMoveReaction:{command,offer:error.offer,choices,faces:error.faces}});
    return {rolls:[],result:{state:next,message:findActor(state,error.offer.actorId).name+' may react',events:{entries:[]} as V2Events}};
  }
}

export function transitionV2Encounter(input: V2Encounter, action: LifecycleAction, expectedVersion: number) {
  const state = readV2Snapshot(input);
  requireRevision(state,expectedVersion);
  const version = expectedVersion+1;
  if (action === 'pause' && state.status === 'active') return readV2Snapshot({...state,status:'paused',version});
  if (action === 'resume' && state.status === 'paused') return readV2Snapshot({...state,status:'active',version});
  if (action === 'terminate' && state.status !== 'completed') return readV2Snapshot({...state,status:'completed',version,
    result:{kind:'terminated',winner:null},combatants:state.combatants.map(stopConcentration),turn:undefined,pendingReplacements:[],pendingMoveReaction:undefined,reactionAvailable:{}});
  throw Error('Invalid lifecycle transition');
}
