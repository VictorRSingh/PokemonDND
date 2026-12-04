import {earlyQuickGuard,isRepeatDefenseMove,reactionMoveIds} from '../move-reactions';
import {isPledgeMove} from '../attack-history';
import { validateAbilityScores } from '../ability-scores';
import { combatModelVersion } from '../combat-model';
import { validateLevel } from '../progression';
import { createRandom, restoreRandom } from '../random';
import { createRulesetSnapshot, restoreRulesetSnapshot } from '../rules';
import type { EncounterKind, EncounterState, RulesetSnapshot } from '../types';
import { activeCapacity, boardPosition, deployed, validatePolicies } from './placement';
import { terrainKey } from '../tactical-prototype';
import type { PublicV2Encounter, V2Encounter, V2Pokemon, V2Rules } from './types';
import { isV2ReactionTrigger } from './types';

const kinds: EncounterKind[] = ['wild','trainer','gym','boss','raid','pvp','custom'];
const statuses = ['setup','active','paused','completed'];
const terrainTypes = ['normal','wall','blocked','difficult','water','hazard'];

export function createV2Encounter(campaignId: string, id: string, kind: EncounterKind, seed: number,
  inherited: RulesetSnapshot = createRulesetSnapshot()): V2Encounter {
  if (!campaignId || !id || !kinds.includes(kind)) throw Error('Invalid encounter identity');
  const {activePokemonLimit:_,...rules} = restoreRulesetSnapshot(inherited);
  return {
    campaignId,id,kind,modelVersion:2,version:0,status:'setup',rngState:createRandom(seed).snapshot(),
    rules:{...rules,battlefield:'grid',initiative:'individual',trainerParticipation:false},
    policies:{allowAdditionalDeployment:false,bagAccess:false,spawnCells:{}},
    teams:[],combatants:[],initiative:[],round:0,nextIndex:0,nextOpponentId:0,pendingReplacements:[],reactionAvailable:{},
  };
}

export function sharedRules(rules: V2Rules): RulesetSnapshot {
  // The shared move and movement helpers use this representation without registering actors.
  return {...rules,activePokemonLimit:6};
}

export function assertPokemon(actor: V2Pokemon) {
  if (!actor || actor.kind !== 'pokemon' || Object.hasOwn(actor,'trainerId') || typeof actor.id !== 'string'
      || !actor.id || typeof actor.name !== 'string' || !actor.name || !['side-0','side-1'].includes(actor.sideId)
      || !['active','recalled'].includes(actor.deployment) || !actor.speed || !Array.isArray(actor.volatile)
      || !actor.pokemon || actor.pokemon.id !== actor.id || typeof actor.pokemon.speciesId !== 'string'
      || !Array.isArray(actor.pokemon.learnedMoves)) throw Error('Invalid Pokémon combatant');
  const attempts=actor.attemptedDefensiveReactions;
  if(attempts!==undefined&&(!Array.isArray(attempts)||new Set(attempts).size!==attempts.length
    ||attempts.some(id=>!isRepeatDefenseMove(id))))throw Error('Invalid defensive reaction history');
  if(actor.usedMoveIds!==undefined&&(!Array.isArray(actor.usedMoveIds)||actor.usedMoveIds.some(id=>typeof id!=='string'||!id)
    ||new Set(actor.usedMoveIds).size!==actor.usedMoveIds.length))throw Error('Invalid move-use history');
  const history=actor.damageHistory;
  if(history!==undefined&&(!history||!positiveInteger(history.round)||!Array.isArray(history.sources)
    ||history.sources.some(source=>!source||typeof source.id!=='string'||!source.id||!positiveInteger(source.turn)
      ||(source.previousTurn!==undefined&&(!positiveInteger(source.previousTurn)||source.previousTurn>=source.turn)))
    ||new Set(history.sources.map(source=>source.id)).size!==history.sources.length))throw Error('Invalid damage history');
  if(actor.enteredTurn!==undefined&&!positiveInteger(actor.enteredTurn))throw Error('Invalid entry turn');
  if(actor.lastFinishedTurn!==undefined&&!positiveInteger(actor.lastFinishedTurn))throw Error('Invalid last finished turn');
  if(actor.lastAttackHit!==undefined&&typeof actor.lastAttackHit!=='boolean')throw Error('Invalid last attack result');
  if(actor.openingGuardUsed!==undefined&&typeof actor.openingGuardUsed!=='boolean')throw Error('Invalid Quick Guard history');
  const pledges=actor.pledgeHits;
  if(pledges!==undefined&&(!pledges||!positiveInteger(pledges.round)||!Array.isArray(pledges.moves)||!pledges.moves.length
    ||pledges.moves.some(move=>!isPledgeMove(move))||new Set(pledges.moves).size!==pledges.moves.length))throw Error('Invalid Pledge history');
  validateAbilityScores(actor.abilityScores);
  validateLevel(actor.level);
  if (![actor.armorClass,actor.maximumHP,actor.currentHP,actor.temporaryHP].every(Number.isSafeInteger)
      || actor.armorClass < 1 || actor.maximumHP < 1 || actor.currentHP < 0 || actor.currentHP > actor.maximumHP || actor.temporaryHP < 0
      || Object.entries(actor.speed).some(([key,speed]) => !['walking','swimming','flying','climbing','burrowing','hovering'].includes(key) || !Number.isSafeInteger(speed) || speed < 0)) {
    throw Error('Invalid Pokémon combat stats');
  }
  if (actor.pokemon.learnedMoves.some(move => !move || typeof move.moveId !== 'string' || !move.pp
      || (move.pp.kind !== 'unlimited' && (move.pp.kind !== 'limited' || !Number.isSafeInteger(move.pp.remaining) || move.pp.remaining < 0)))) {
    throw Error('Invalid move resource');
  }
  if (actor.deployment === 'recalled' ? actor.position !== undefined : !actor.position || !boardPosition(actor.position,60)) {
    throw Error('Invalid Pokémon position');
  }
  if (actor.entry !== undefined && (!actor.entry || !Number.isSafeInteger(actor.entry.initiative) || !positiveInteger(actor.entry.eligibleRound)
    || (actor.entry.lastTurnRound !== undefined && !positiveInteger(actor.entry.lastTurnRound)))) throw Error('Invalid entry initiative');
}

function positiveInteger(value: number) { return Number.isSafeInteger(value) && value > 0; }
function nonnegativeInteger(value: number) { return Number.isSafeInteger(value) && value >= 0; }

export function validateTerrain(terrain: Readonly<Record<string,string>>) {
  if (!terrain || typeof terrain !== 'object' || Array.isArray(terrain) || Object.keys(terrain).length > 225
      || Object.entries(terrain).some(([key,tile]) => {
        const [x,y] = key.split(',').map(Number);
        return key !== `${x},${y}` || !boardPosition({x,y,elevation:0}) || !terrainTypes.includes(tile);
      })) throw Error('Invalid terrain');
}

export function validateV2Snapshot<State extends PublicV2Encounter>(state: State): State {
  if (state.modelVersion !== 2 || typeof state.campaignId !== 'string' || !state.campaignId
    || !state.rules || state.rules.initiative !== 'individual' || state.rules.battlefield !== 'grid'
    || state.rules.trainerParticipation !== false || Object.hasOwn(state.rules,'activePokemonLimit')
    || !Array.isArray(state.teams) || !Array.isArray(state.pendingReplacements)
    || (state.turnNumber!==undefined&&!nonnegativeInteger(state.turnNumber))
    || !nonnegativeInteger(state.round) || !nonnegativeInteger(state.nextIndex)
    || state.nextIndex > state.initiative.length || !nonnegativeInteger(state.nextOpponentId)) throw Error('Invalid v2 combat snapshot');
  restoreRulesetSnapshot(sharedRules(state.rules));
  validatePolicies(state.policies);
  if (state.battlefieldTerrain !== undefined) validateTerrain(state.battlefieldTerrain);
  const teams = new Map<string,V2Encounter['teams'][number]>();
  const members = new Set<string>();
  for (const team of state.teams) {
    if (!team || typeof team.id !== 'string' || !team.id || typeof team.memberId !== 'string' || !team.memberId
      || typeof team.trainerName !== 'string' || team.sideId !== 'side-0' || teams.has(team.id) || members.has(team.memberId)) throw Error('Invalid team identity');
    teams.set(team.id,team);
    members.add(team.memberId);
  }
  const actors = new Map<string,V2Pokemon>();
  const occupancy = new Set<string>();
  const teamCounts = new Map<string,number>();
  for (const actor of state.combatants) {
    assertPokemon(actor);
    const turnNumber=state.turnNumber??1;
    if(actor.pledgeHits&&actor.pledgeHits.round>state.round)throw Error('Pledge history is ahead of the encounter');
    if((actor.lastFinishedTurn??0)>turnNumber||actor.damageHistory&&(actor.damageHistory.round>state.round
      ||actor.damageHistory.sources.some(source=>source.turn>turnNumber)))throw Error('Damage history is ahead of the encounter');
    if (actors.has(actor.id) || (actor.sideId === 'side-0' ? !actor.teamId || !teams.has(actor.teamId) : actor.teamId !== undefined)) throw Error('Invalid actor membership');
    actors.set(actor.id,actor);
    if (actor.teamId) {
      const count = (teamCounts.get(actor.teamId) ?? 0) + 1;
      if (count > 6) throw Error('Travelling team exceeds six Pokémon');
      teamCounts.set(actor.teamId,count);
    }
    if (deployed(actor)) {
      const key = `${actor.position!.x},${actor.position!.y},${actor.position!.elevation}`;
      const tile = state.battlefieldTerrain?.[terrainKey(actor.position!)];
      if (occupancy.has(key) || !activeCapacity(state,actor) || actor.position!.elevation === 0 && (tile === 'wall' || tile === 'blocked')) throw Error('Invalid deployment capacity or occupancy');
      occupancy.add(key);
    }
    if (actor.entry && (actor.entry.eligibleRound > state.round + 1 || (actor.entry.lastTurnRound ?? 0) > state.round)) throw Error('Invalid entry round');
    if (actor.entry && state.status === 'setup' || !actor.entry && deployed(actor) && (state.status === 'active' || state.status === 'paused')) throw Error('Invalid entry state');
  }
  const slotIds = new Set<string>();
  for (const slot of state.initiative) {
    if (!slot || !Array.isArray(slot.combatantIds) || slot.combatantIds.length !== 1 || slot.combatantIds[0] !== slot.id
        || !actors.get(slot.id)?.entry || slot.initiative !== actors.get(slot.id)?.entry?.initiative || slotIds.has(slot.id)) throw Error('Invalid initiative slot');
    slotIds.add(slot.id);
  }
  for (const [id,available] of Object.entries(state.reactionAvailable)) {
    const actor = actors.get(id);
    if (!actor || typeof available !== 'boolean' || available && (!deployed(actor) || !actor.entry?.lastTurnRound
        || actor.entry.eligibleRound > actor.entry.lastTurnRound)) throw Error('Invalid reaction budget');
  }
  const pending = new Set<string>();
  for (const id of state.pendingReplacements) {
    const outgoing = actors.get(id);
    if (!outgoing?.teamId || outgoing.deployment !== 'active' || outgoing.currentHP !== 0 || pending.has(id)
      || !state.combatants.some(actor => actor.teamId === outgoing.teamId && actor.deployment === 'recalled' && actor.currentHP > 0)) throw Error('Invalid pending replacement');
    pending.add(id);
  }
  if (state.turn) {
    const slot = state.initiative[state.turn.slotIndex];
    const actor = slot && actors.get(slot.id);
    if (!actor || !deployed(actor) || (actor.entry?.eligibleRound ?? Infinity) > state.round || actor.entry?.lastTurnRound !== state.round || state.turn.round !== state.round
      || state.nextIndex !== state.turn.slotIndex + 1 || !state.turn.resources
      || typeof state.turn.resources.actionAvailable !== 'boolean' || typeof state.turn.resources.bonusActionAvailable !== 'boolean'
      || !state.turn.movementRemaining || !nonnegativeInteger(state.turn.movementRemaining[actor.id])
      || Object.keys(state.turn.movementRemaining).length !== 1
        || [state.turn.movementDebt,state.turn.dashCount].some(map=>map!==undefined&&(typeof map!=='object'||map===null||Object.entries(map).some(([id,n])=>id!==actor.id||!nonnegativeInteger(n))))
        || ((state.turn.movementDebt?.[actor.id]??0)>0&&state.turn.movementRemaining[actor.id]>0)) throw Error('Invalid current turn');
  }
  const offer=state.pendingMoveReaction;
  if(offer){
    const reactor=actors.get(offer.offer?.actorId);
    if((state.status!=='active'&&state.status!=='paused')||!reactor||!deployed(reactor)||!isV2ReactionTrigger(offer.command)
      ||('actorId' in offer.command&&(!state.turn||!state.initiative[state.turn.slotIndex]?.combatantIds.includes(offer.command.actorId)))
      ||('outgoingId' in offer.command&&!state.pendingReplacements.includes(offer.command.outgoingId))
      ||(offer.offer.incomingMove===undefined&&((!state.reactionAvailable[reactor.id]&&!(earlyQuickGuard(state,reactor)&&Array.isArray(offer.offer.moveIds)&&offer.offer.moveIds.length===1&&offer.offer.moveIds[0]==='quick-guard'))||!['attack','ai','move'].includes(offer.command.action)))
      ||typeof offer.offer.key!=='string'||!Array.isArray(offer.offer.moveIds)||!offer.offer.moveIds.length
      ||(offer.offer.incomingDamage!==undefined&&!positiveInteger(offer.offer.incomingDamage))
      ||(offer.offer.incomingMove!==undefined&&(typeof offer.offer.incomingMove!=='string'||!offer.offer.incomingMove))
      ||offer.offer.moveIds.some(id=>!reactionMoveIds.includes(id))||!Array.isArray(offer.choices)
      ||new Set(offer.choices.map(choice=>choice.key)).size!==offer.choices.length
      ||offer.choices.some(choice=>typeof choice.key!=='string'||!actors.has(choice.actorId)||choice.key===offer.offer.key
       ||choice.moveId!==undefined&&!reactionMoveIds.some(id=>id===choice.moveId))
      ||!Array.isArray(offer.faces)||offer.faces.length>1000||offer.faces.some(face=>face!==null&&(!Number.isSafeInteger(face)||face<1||face>1000)))throw Error('Invalid pending move reaction');
  }
  if (state.status === 'setup' && (state.round !== 0 || state.turn || state.initiative.length || pending.size)
    || (state.status === 'active' || state.status === 'paused') && (!positiveInteger(state.round) || (!state.turn && !pending.size))
    || state.status === 'completed' && (state.turn || pending.size || !state.result)
    || state.status !== 'completed' && state.result) throw Error('Invalid combat lifecycle');
  return state;
}

export function decodeCombatSnapshot(value: unknown, scope?: {
  id: string; campaignId: string; version: number; status: EncounterState['status'];
}): EncounterState | V2Encounter {
  const model = combatModelVersion(value);
  const state = value as EncounterState;
  if (typeof state.id !== 'string' || !state.id || !kinds.includes(state.kind) || !statuses.includes(state.status)
    || !nonnegativeInteger(state.version) || !Array.isArray(state.combatants) || !Array.isArray(state.initiative)
    || !state.reactionAvailable || typeof state.reactionAvailable !== 'object' || Array.isArray(state.reactionAvailable)
    || typeof state.rngState !== 'string'
    || (scope && (state.id !== scope.id || state.campaignId !== scope.campaignId || state.version !== scope.version || state.status !== scope.status))) {
    throw Error('Invalid combat snapshot envelope');
  }
  restoreRandom(state.rngState);
  if (model === 2) return validateV2Snapshot(value as V2Encounter);
  restoreRulesetSnapshot(state.rules);
  if (state.combatants.some(actor => !actor || (actor.kind !== 'trainer' && actor.kind !== 'pokemon')
    || Object.hasOwn(actor,'teamId') || Object.hasOwn(actor,'entry')) || ((state.status === 'active' || state.status === 'paused')
    && !state.initiative[state.turn?.slotIndex ?? -1])) throw Error('Invalid legacy combat snapshot');
  return state;
}

export function readV2Snapshot(value: unknown): V2Encounter {
  const state = decodeCombatSnapshot(value);
  if (!('modelVersion' in state) || state.modelVersion !== 2) throw Error('V2 combat snapshot required');
  return state;
}
