import {effectiveSpeed} from '../defensive-effects';
import type { GameDataRegistry } from '../../data/registry';
import { getAbilityModifier } from '../ability-scores';
import { resolveBattleTurnEnd, resolveBattleTurnStart } from '../battle';
import { rollD20 } from '../d20';
import { diceOwner, restoreRandom } from '../random';
import type { EncounterState } from '../types';
import type { SelectMoveReaction } from '../move-reactions';
import { deployed, replacementPositions } from './placement';
import { sharedRules } from './snapshot';
import type { V2Encounter, V2Events, V2Pokemon } from './types';

type EntryEvent = V2Events['entries'][number];

export function battleView(state: V2Encounter): EncounterState {
  return {...state,rules:sharedRules(state.rules)};
}

export function resolvedState(state: V2Encounter, effect: EncounterState): V2Encounter {
  // Shared effects spread each Pokémon's existing metadata and cannot add or remove actors.
  return {...state,combatants:effect.combatants as readonly V2Pokemon[],turn:effect.turn,
    reactionAvailable:effect.reactionAvailable,rngState:effect.rngState,
    environment:effect.environment,environmentEvents:effect.environmentEvents,battlefieldTerrain:effect.battlefieldTerrain,...(effect.poisonClouds?{poisonClouds:effect.poisonClouds}:{}),...(effect.zones?{zones:effect.zones}:{}),...(effect.concentrationEvents?{concentrationEvents:effect.concentrationEvents}:{})};
}

export function compareIds(a: string,b: string) { return a < b ? -1 : a > b ? 1 : 0; }

export function rollEntry(state: V2Encounter, actor: V2Pokemon, eligibleRound: number, entries: EntryEvent[]) {
  const random = restoreRandom(state.rngState);
  const initiative = actor.entry?.initiative ?? diceOwner(actor.name,'Initiative',() =>
    rollD20(getAbilityModifier(actor.abilityScores.dex),random,{},state.rules.rollMode === 'automatic' ? 'automatic' : 'digital').total);
  if (!actor.position) throw Error('Entry requires a battlefield position');
  entries.push({actorId:actor.id,initiative,eligibleRound,rolled:!actor.entry,position:{...actor.position}});
  return {...state,rngState:random.snapshot(),combatants:state.combatants.map(other => other.id === actor.id
    ? {...actor,entry:{...actor.entry,initiative,eligibleRound}} : other)};
}

export function reservesFor(state: Pick<V2Encounter, 'combatants'>, outgoing: V2Pokemon) {
  return state.combatants.filter(actor => actor.teamId && actor.teamId === outgoing.teamId
    && actor.sideId === outgoing.sideId && actor.deployment === 'recalled' && actor.currentHP > 0);
}

function beginRound(state: V2Encounter, round: number): V2Encounter {
  if (!Number.isSafeInteger(round)) throw Error('Round limit reached');
  const initiative = state.combatants.flatMap(actor => deployed(actor) && actor.entry && actor.entry.eligibleRound <= round
    ? [{id:actor.id,combatantIds:[actor.id],initiative:actor.entry.initiative}] : []);
  initiative.sort((a,b) => b.initiative - a.initiative || compareIds(a.id,b.id));
  return {...state,round,nextIndex:0,initiative,turn:undefined,combatants:state.combatants.map(actor =>
    actor.modifiers?.some(effect => !effect.expiresOnTurn && effect.expiresRound <= round)
      ? {...actor,modifiers:actor.modifiers.filter(effect => effect.expiresOnTurn || effect.expiresRound > round)} : actor)};
}

export function finishTurn(state: V2Encounter, actorId: string, registry: GameDataRegistry) {
  const resolved = resolvedState(state,resolveBattleTurnEnd(battleView(state),[actorId],{},registry));
  return {...resolved,turn:undefined};
}

function refreshPending(state: V2Encounter) {
  const pendingReplacements = state.combatants.filter(actor => actor.teamId && actor.deployment === 'active'
    && actor.currentHP === 0 && reservesFor(state,actor).length).map(actor => actor.id).sort(compareIds);
  const reactionAvailable = Object.fromEntries(state.combatants.map(actor => [actor.id,
    deployed(actor) && state.reactionAvailable[actor.id] === true]));
  return {...state,pendingReplacements,reactionAvailable};
}

function terminal(state: V2Encounter): V2Encounter {
  const viable = new Set(state.combatants.filter(actor => deployed(actor) || state.pendingReplacements.includes(actor.id)).map(actor => actor.sideId));
  if (viable.size > 1) return state;
  const winner = [...viable][0];
  return {...state,status:'completed',result:winner ? {kind:'victory',winner} : {kind:'draw',winner:null},
    turn:undefined,pendingReplacements:[],reactionAvailable:{}};
}

/** Runs only bounded turn entry and advances past a cursor at most once per actor per round. */
export function settleTurn(input: V2Encounter,registry?:GameDataRegistry,selectMoveReaction?:SelectMoveReaction): V2Encounter {
  let state = terminal(refreshPending(input));
  while (state.status === 'active') {
    const currentId = state.turn && state.initiative[state.turn.slotIndex]?.id;
    if (state.combatants.some(actor => actor.id === currentId && deployed(actor))) return state;
    state = {...state,turn:undefined};
    if (state.pendingReplacements.some(id => {
      const outgoing = state.combatants.find(actor => actor.id === id)!;
      return reservesFor(state,outgoing).some(reserve => replacementPositions(state,outgoing,reserve).length > 0);
    })) return state;

    let cursor = state.nextIndex;
    let candidate: V2Pokemon | undefined;
    while (cursor < state.initiative.length) {
      const id = state.initiative[cursor++].id;
      candidate = state.combatants.find(actor => actor.id === id && deployed(actor) && actor.entry
        && actor.entry.eligibleRound <= state.round && actor.entry.lastTurnRound !== state.round);
      if (candidate) break;
    }
    if (!candidate) {
      if (!state.combatants.some(deployed)) return {...state,nextIndex:cursor};
      state = beginRound(state,state.round+1);
      continue;
    }
    const actorId = candidate.id;
    const turn = {round:state.round,slotIndex:cursor-1,resources:{actionAvailable:true,bonusActionAvailable:true},
      movementRemaining:{[actorId]:effectiveSpeed(candidate,'walking',battleView(state))}};
    const entered = {...state,nextIndex:cursor,turn,turnNumber:(state.turnNumber??1)+1,reactionAvailable:{...state.reactionAvailable,[actorId]:state.rules.reactions},
      combatants:state.combatants.map(actor => actor.id === actorId
        ? {...actor,dodging:false,entry:{...actor.entry!,lastTurnRound:state.round}} : actor)};
    state = resolvedState(entered,resolveBattleTurnStart(battleView(entered),[actorId],{},registry,selectMoveReaction));
    state = terminal(refreshPending(state));
  }
  return state;
}

export function startV2(state: V2Encounter, entries: EntryEvent[]) {
  const active = state.combatants.filter(deployed).sort((a,b) => compareIds(a.id,b.id));
  if (new Set(active.map(actor => actor.sideId)).size < 2) throw Error('At least two opposing Pokémon sides required');
  let started = {...state,status:'active' as const} as V2Encounter;
  for (const actor of active) started = rollEntry(started,actor,1,entries);
  return beginRound({...started,turnNumber:0},1);
}
