export type MultiplayerLobbyPlayer = { player: boolean; ready: boolean };

export function multiplayerLaunchState(players: MultiplayerLobbyPlayer[], serverCanStart: boolean) {
  const activePlayers = players.filter(player => player.player);
  const readyCount = activePlayers.filter(player => player.ready).length;
  const playerCount = activePlayers.length;
  const canStart = serverCanStart && playerCount >= 2 && readyCount === playerCount;

  return {
    playerCount,
    readyCount,
    canStart,
    message: playerCount < 2
      ? 'Invite at least one more player to begin.'
      : readyCount < playerCount
        ? 'Waiting for every player to choose and ready their party.'
        : canStart
          ? 'Everyone is ready. The host can start the adventure.'
          : 'The host is finishing room setup.',
  };
}
