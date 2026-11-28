import type { Lobby } from '../multiplayer';
import { deployed } from './placement';
import type { V2Encounter } from './types';

export function publicV2Encounter(state: V2Encounter) {
  const {rngState:_,...visible} = state;
  return visible;
}

export function v2Lobby(state: Pick<V2Encounter, 'teams' | 'combatants'>, ready: Lobby['ready']): Lobby {
  const members = new Map(state.teams.map(team => [team.id, team.memberId]));
  const owners = Object.fromEntries(state.combatants.flatMap(actor => {
    const member = actor.teamId && members.get(actor.teamId);
    return member ? [[actor.id, member]] : [];
  }));
  return { owners, ready };
}

export function v2Readiness(state: Pick<V2Encounter, 'teams' | 'combatants'>, ready: Readonly<Record<string,boolean>>) {
  const teams = state.teams.map(team => {
    const selected = state.combatants.filter(actor => actor.teamId === team.id);
    const active = selected.filter(deployed).length;
    return {teamId:team.id,memberId:team.memberId,trainerName:team.trainerName,
      selected:selected.length,active,ready:active>0 && ready[team.memberId] === true};
  });
  return {teams,total:teams.length,ready:teams.filter(team => team.ready).length,
    ownedActive:teams.some(team => team.active>0),
    opponentActive:state.combatants.some(actor => actor.sideId === 'side-1' && deployed(actor))};
}
