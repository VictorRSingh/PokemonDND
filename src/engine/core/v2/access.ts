import type { Lobby, Principal } from '../multiplayer';
import { deployed } from './placement';
import { v2Readiness } from './views';
import type { V2Command, PublicV2Encounter } from './types';

export type SavedCombatCommand = V2Command | { action: 'ready'; ready: boolean } | {
  action: 'trainer'; actorId: string; targetId: string; kind: 'attack' | 'potion' | 'help';
};

export function v2OnlyCommand(command: SavedCombatCommand) {
  return command.action === 'move-reaction' || command.action === 'resolve-move-switch' || command.action === 'use-potion' || command.action === 'capture' || command.action === 'deploy' || command.action === 'replace-fainted'
    || command.action === 'decline-replacement' || command.action === 'encounter-policy' || command.action === 'escape';
}

export function authorizeV2(state: PublicV2Encounter, lobby: Lobby | null, principal: Principal, command: SavedCombatCommand, rosterMember?: string): string | undefined {
  const { memberId, manager, player, automated, override } = principal;
  const hasOverride = manager && !automated && override === true;
  if (override && !hasOverride) return 'DM override permission required';
  const controls = (id: string) => {
    const actor = state.combatants.find(candidate => candidate.id === id);
    if (!actor) return 'Encounter Pokémon required';
    if (actor.sideId === 'side-1') return manager && !automated ? undefined : 'Human DM permission required for opponent actions';
    const owns = player && state.teams.some(team => team.id === actor.teamId && team.memberId === memberId);
    return owns || hasOverride ? undefined : 'Pokémon ownership required';
  };

  if(state.pendingMoveReaction&&command.action!=='move-reaction')return 'Resolve the pending move reaction first';
  switch (command.action) {
    case 'move-reaction':
      return state.pendingMoveReaction?.offer.actorId===command.actorId ? controls(command.actorId) : 'No reaction available for this Pokémon';
    case 'use-potion': return !player||override||!automated?'Automated player item use only':controls(command.actorId);
    case 'capture': return !player||override||!automated?'Automated player capture only':controls(command.actorId);
    case 'trainer':
      return 'Trainer tactical actions are unavailable in v2';
    case 'register':
      if (command.side === 1) return manager && command.selection.kind === 'species' ? undefined : 'Generated opponents require DM permission';
      return player && command.selection.kind === 'roster' && rosterMember === memberId ? undefined : 'Active campaign roster ownership required';
    case 'ready':
      return lobby && state.status === 'setup' && player && v2Readiness(state, lobby.ready).teams.some(team => team.memberId === memberId && team.active)
        ? undefined : 'Select an active Pokémon before setting multiplayer readiness';
    case 'start': {
      if (!manager) return 'DM permission required';
      const checks = v2Readiness(state, lobby?.ready ?? {});
      if (lobby && checks.total < 2) return 'At least two player trainers are required';
      if (!checks.ownedActive || !checks.opponentActive) return 'Deploy an owned ally and a generated opponent before launch';
      if (lobby && checks.ready !== checks.total) return 'All registered trainers must be ready';
      return undefined;
    }
    case 'configure': case 'map': case 'environment': case 'encounter-policy':
      return manager ? undefined : 'DM permission required';
    case 'place': case 'deploy-setup': case 'remove-setup': {
      const actor = state.combatants.find(candidate => candidate.id === command.actorId);
      if (state.status !== 'setup' || !actor) return 'Setup Pokémon required';
      return actor.sideId === 'side-1' ? manager ? undefined : 'DM permission required' : controls(actor.id);
    }
    case 'replace-fainted': case 'decline-replacement':
      return controls(command.outgoingId);
    case 'resolve-move-switch':
      return state.pendingMoveSwitches?.[0]?.targetId===command.outgoingId ? controls(command.outgoingId) : 'No matching move replacement decision';
    case 'ai':
      return manager && automated && state.combatants.some(actor => actor.id === command.actorId && actor.sideId === 'side-1' && deployed(actor))
        ? undefined : 'Automated opponent permission required';
    case 'ruling':
      return !manager || automated ? 'Human DM permission required' : controls(command.actorId);
    case 'move':
      if ((command.decline || command.reactions?.length) && !hasOverride) return 'Human DM must resolve opportunity reactions';
      return controls(command.actorId);
    default:
      return controls(command.actorId);
  }
}
