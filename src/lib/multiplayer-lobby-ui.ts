export type MultiplayerLobbyPlayer = { player: boolean; ready: boolean; host?: boolean; hasParty?: boolean };

export function multiplayerLaunchState(players: MultiplayerLobbyPlayer[], serverCanStart: boolean) {
  const activePlayers = players.filter(player => player.player);
  const readyCount = activePlayers.filter(player => player.ready || player.host && player.hasParty).length;
  const playerCount = activePlayers.length;
  const canStart = serverCanStart && playerCount >= 2 && readyCount === playerCount;

  return {
    playerCount,
    readyCount,
    canStart,
    message: playerCount < 2
      ? 'Invite at least one more player to begin.'
      : readyCount < playerCount
        ? 'Waiting for each guest to choose and ready a party.'
        : canStart
          ? 'Everyone is ready. The host can start the adventure.'
          : 'The host is finishing room setup.',
  };
}

// Complete room setup before entering the shared lobby. Re-read committed state
// on retry so a successful publication is never repeated after a lost response.
type RoomRequest = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
type DestinationLobby = { campaignId: string; revision: number; open: boolean; manager: boolean; definitionId: string|null; configurationCurrent: boolean };
type DestinationView = { next: { campaignId: string; revision: number }; definitions: { id: string; title: string }[] };

export async function ensureBellwaterDestination(api: string, id: string, request: RoomRequest, commandId = () => crypto.randomUUID()) {
  const lobby = await request<DestinationLobby>(api+'/lobby');
  if(lobby.campaignId!==id || !lobby.open || !lobby.manager) throw Error('Only a manager can finish an open room setup.');
  if(lobby.definitionId && lobby.configurationCurrent) return lobby.definitionId;
  const view = await request<DestinationView>(api+'/adventure');
  if(view.next.campaignId!==id || view.next.revision!==lobby.revision) throw Error('Room changed. Retry room setup.');
  let definitionId = lobby.definitionId ?? view.definitions.find(d=>d.title==='Bellwater: Marsh Expedition')?.id;
  let revision = lobby.revision;
  if(!definitionId){
    if(view.definitions.length) throw Error('Existing adventure needs an explicit destination selection.');
    const published=await request<{definitionId:string;revision:number}>(api+'/adventure/definitions','POST',{commandId:commandId(),expectedRevision:revision,template:'bellwater-world'});
    definitionId=published.definitionId;
    revision=published.revision;
  }
  await request(api+'/lobby','POST',{commandId:commandId(),expectedRevision:revision,command:{kind:'configure',definitionId}});
  const confirmed=await request<DestinationLobby>(api+'/lobby');
  if(confirmed.campaignId!==id||confirmed.definitionId!==definitionId||!confirmed.configurationCurrent)throw Error('Destination setup was not confirmed. Retry room setup.');
  return definitionId;
}
