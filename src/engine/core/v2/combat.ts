import type { GameDataRegistry } from '../../data/registry';
import { decideEnemy, planReactions, type Difficulty } from '../combat-ai';
import { spendTurnResource } from '../encounter';
import { setEnvironment } from '../environment';
import { manualPrototype } from '../manual-prototype';
import { generatedPokemon } from '../persistent-combat';
import type { LifecycleAction } from '../persistent-lifecycle';
import { prototypeAction } from '../prototype';
import { withDice } from '../random';
import { rosterCombatant, type RosterEntry } from '../roster-prototype';
import { statusRestrictions } from '../status-rules';
import { routeCandidates, tacticalAction, tacticalRoute, type TerrainMap } from '../tactical-prototype';
import type { EncounterState, Position } from '../types';
import { activeCapacity, boardPosition, deployed, legalPlacement, replacementPositions, samePosition, setupPosition, v2Bounds, validatePolicies } from './placement';
import { assertPokemon, readV2Snapshot, validateTerrain } from './snapshot';
import { battleView, finishTurn, reservesFor, resolvedState, rollEntry, settleTurn, startV2 } from './turns';
import type { V2Command, V2Encounter, V2Events, V2Pokemon, V2Team } from './types';

type Registration = RosterEntry & {memberId:string};
type Context = {
  registry: GameDataRegistry;
  roster?: readonly Registration[];
  automated?: boolean;
  difficulty?: Difficulty;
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

function currentActor(state: V2Encounter,id: string) {
  if (state.status !== 'active' || !state.turn || state.initiative[state.turn.slotIndex]?.id !== id) throw Error('Pokémon is not in its turn');
  const actor = findActor(state,id);
  if (!deployed(actor)) throw Error('Pokémon unavailable');
  return actor;
}

function payAction(state: V2Encounter,actor: V2Pokemon) {
  if (actor.actionForfeited || statusRestrictions(actor).incapacitated) throw Error('Action unavailable');
  const view = battleView(state);
  return resolvedState(state,spendTurnResource(view,view.version,actor.id,'action'));
}

function activate(state: V2Encounter,incoming: V2Pokemon,position: Position,entries: EntryEvent[]) {
  const actor: V2Pokemon = {...incoming,deployment:'active',position:{...position}};
  return rollEntry({...state,reactionAvailable:{...state.reactionAvailable,[actor.id]:false}},actor,state.round+1,entries);
}

function recall(state: V2Encounter,actor: V2Pokemon): V2Encounter {
  return changedActor({...state,reactionAvailable:{...state.reactionAvailable,[actor.id]:false}},
    {...actor,deployment:'recalled',position:undefined,dodging:false});
}

function teamReserve(state: V2Encounter,actor: V2Pokemon,id: string) {
  const reserve = reservesFor(state,actor).find(candidate => candidate.id === id);
  if (!reserve) throw Error('Eligible reserve required from the same team');
  return reserve;
}

function switchPokemon(state: V2Encounter,c: Extract<V2Command,{action:'switch'}>,context: Context,entries: EntryEvent[]) {
  const outgoing = currentActor(state,c.actorId);
  const incoming = teamReserve(state,outgoing,c.incomingId);
  const position = outgoing.position!;
  if (!legalPlacement(state,position,outgoing.id) || !activeCapacity(state,incoming,outgoing.id)) throw Error('Outgoing position cannot accept a reserve');
  const finished = finishTurn(payAction(state,outgoing),outgoing.id,context.registry);
  return activate(recall(finished,findActor(finished,outgoing.id)),incoming,position,entries);
}

function replaceFainted(state: V2Encounter,c: Extract<V2Command,{action:'replace-fainted'}>,context: Context,entries: EntryEvent[]) {
  if (!state.pendingReplacements.includes(c.outgoingId)) throw Error('No pending replacement');
  const outgoing = findActor(state,c.outgoingId);
  const incoming = teamReserve(state,outgoing,c.incomingId);
  const positions = replacementPositions(state,outgoing,incoming);
  if (!positions.length) throw Error('No legal replacement position; replacement remains pending');
  const position = c.position ?? (context.automated || samePosition(outgoing.position,positions[0]) ? positions[0] : undefined);
  if (!position || !positions.some(option => samePosition(option,position))) throw Error('Select an eligible replacement position');
  return activate(recall(state,outgoing),incoming,position,entries);
}

function deployAdditional(state: V2Encounter,c: Extract<V2Command,{action:'deploy'}>,entries: EntryEvent[]) {
  if (!state.policies.allowAdditionalDeployment) throw Error('Additional deployment is disabled');
  const actor = currentActor(state,c.actorId);
  const incoming = teamReserve(state,actor,c.incomingId);
  if (!legalPlacement(state,c.position) || !activeCapacity(state,incoming)
    || !state.policies.spawnCells[actor.sideId]?.some(position => samePosition(position,c.position))) throw Error('Invalid spawn position or deployment limit');
  return activate(payAction(state,actor),incoming,c.position,entries);
}

function resolvePokemonCommand(state:V2Encounter,c:Extract<V2Command,{action:'attack'|'move'|'ai'|'end-turn'|'dash'|'dodge'|'disengage'|'ruling'}>,
  context:Context): {state:V2Encounter;message:string} {
  const actor = currentActor(state,c.actorId);
  const view = battleView(state);
  const terrain = (state.battlefieldTerrain ?? {}) as TerrainMap;
  const registry = context.registry;
  let effect: {state:EncounterState;message:string};
  switch (c.action) {
    case 'end-turn': return {state:finishTurn(state,actor.id,registry),message:`${actor.name} ended its turn`};
    case 'attack':
      findActor(state,c.targetId);
      effect = prototypeAction(view,registry,c.moveId,actor.id,c.targetId,false);
      break;
    case 'ruling': effect = manualPrototype(view,c.actorId,c.targetId,c.moveId,c.amount,c.reason,false); break;
    case 'move': {
      if (c.path.some(position => !boardPosition(position,60))) throw Error('Outside battlefield');
      const planned = context.automated && actor.sideId === 'side-0'
        ? planReactions(view,registry,actor.id,routeCandidates(view,registry,actor.id,c.path),'automated',true,context.difficulty??'normal')
        : undefined;
      effect = tacticalRoute(view,registry,actor.id,c.path,terrain,c.mode??'walking',planned?.automatic??c.reactions??[],
        planned ? planned.manual.length===0 : c.decline??false,false);
      break;
    }
    case 'ai': {
      if (!context.automated || actor.sideId !== 'side-1') throw Error('AI actor unavailable');
      const difficulty = state.difficultyOverride && state.difficultyOverride !== 'campaign' ? state.difficultyOverride : context.difficulty ?? 'normal';
      const decision = decideEnemy(view,registry,actor.id,terrain,v2Bounds,difficulty);
      if (decision.kind === 'end') return {state:finishTurn(state,actor.id,registry),message:`AI: ${decision.reason}`};
      effect = decision.kind === 'move' ? tacticalRoute(view,registry,actor.id,decision.path,terrain,'walking',[],false,false)
        : decision.kind === 'attack' ? prototypeAction(view,registry,decision.moveId,actor.id,decision.targetId,false)
        : tacticalAction(view,actor.id,'dodge');
      return {state:resolvedState(state,effect.state),message:`AI: ${decision.reason} | ${effect.message}`};
    }
    default: effect = tacticalAction(view,actor.id,c.action);
  }
  return {...effect,state:resolvedState(state,effect.state)};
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
    case 'switch': return {state:switchPokemon(state,c,context,entries),message:'Pokémon switched'};
    case 'replace-fainted': return {state:replaceFainted(state,c,context,entries),message:'Fainted Pokémon replaced'};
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
    case 'attack': case 'move': case 'ai': case 'end-turn': case 'dash': case 'dodge': case 'disengage': case 'ruling':
      return resolvePokemonCommand(state,c,context);
    default: throw Error('Unsupported v2 combat command');
  }
}

function requireRevision(state: V2Encounter, expectedVersion: number) {
  if (state.version !== expectedVersion) throw Error('Stale encounter version');
  if (state.version >= 2147483647) throw Error('Encounter revision limit reached');
}

/** The pure rules boundary. Persistent services authorize commands before calling it. */
export function applyV2Combat(input: V2Encounter, expectedVersion: number, command: V2Command, context: Context,
  faces: readonly (number|null)[] = []) {
  const state = readV2Snapshot(input);
  requireRevision(state,expectedVersion);
  const manual = state.rules.rollMode === 'manual';
  if (!manual && faces.length) throw Error('Manual rolls disabled');
  if (faces.includes(null) && !state.hybridDice) throw Error('Digital substitution disabled');
  if (manual && command.action === 'ai' && !state.hybridDice) throw Error('AI requires automatic dice');
  return withDice(faces,manual && command.action !== 'ai',() => {
    const entries: EntryEvent[] = [];
    const executionState = manual ? {...state,rules:{...state.rules,rollMode:'digital' as const}} : state;
    const result = resolve(executionState,command,context,entries);
    const advanced = result.state.status === 'active' ? settleTurn(result.state) : result.state;
    const rules = command.action === 'configure' && command.dice !== undefined ? advanced.rules : state.rules;
    const next = readV2Snapshot({...advanced,rules,version:expectedVersion+1});
    return {state:next,message:result.message,events:{entries} satisfies V2Events};
  });
}

export function transitionV2Encounter(input: V2Encounter, action: LifecycleAction, expectedVersion: number) {
  const state = readV2Snapshot(input);
  requireRevision(state,expectedVersion);
  const version = expectedVersion+1;
  if (action === 'pause' && state.status === 'active') return readV2Snapshot({...state,status:'paused',version});
  if (action === 'resume' && state.status === 'paused') return readV2Snapshot({...state,status:'active',version});
  if (action === 'terminate' && state.status !== 'completed') return readV2Snapshot({...state,status:'completed',version,
    result:{kind:'terminated',winner:null},turn:undefined,pendingReplacements:[],reactionAvailable:{}});
  throw Error('Invalid lifecycle transition');
}
