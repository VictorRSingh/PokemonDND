import { deployed } from './placement';
import type { V2Encounter } from './types';

export function publicV2Encounter(state: V2Encounter) {
  const {rngState:_,...visible} = state;
  return visible;
}

export function v2Readiness(state: V2Encounter, ready: Readonly<Record<string,boolean>>) {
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
