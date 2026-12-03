import type { AdventureView } from './adventure-view';
import type { AdventureCommand } from './adventure-input';
import { savedBattleHref } from './campaign-adventure';

type WorldIntent = { kind:'travel'|'discover-encounter'|'choose'|'prepare-encounter'; key:string };

/** Renderer-neutral adapter. World events are requests, never authoritative outcomes. */
export function worldIntentToCommand(view:AdventureView,intent:WorldIntent,commandId:string):AdventureCommand {
  const {next,world}=view;
  if (!world || world.status!=='running' || (!next.capabilities.player && !next.capabilities.manager)) throw Error('Exploration unavailable');
  const {visitId}=world;
  const common={commandId,expectedRevision:next.revision};
  if(intent.kind==='prepare-encounter'){
    if(next.state!=='discovered'||!next.encounter?.canPrepare||next.encounter.id!==intent.key) throw Error('Unknown encounter link');
    return {...common,command:{kind:'prepare-encounter',visitId,linkId:intent.key}};
  }
  if(!['exploration','scene'].includes(next.state)) throw Error('Exploration unavailable');
  if(intent.kind==='travel'){
    if(!world.connections.some(link=>link.key===intent.key&&link.origin===world.location)) throw Error('Unknown connection');
    return {...common,command:{kind:'travel',visitId,connectionId:intent.key}};
  }
  if(intent.kind==='discover-encounter'){
    if(!world.encounterChoices?.some(choice=>choice.key===intent.key)) throw Error('Unknown encounter');
    return {...common,command:{kind:'discover-encounter',visitId,choiceId:intent.key}};
  }
  if(!world.actions.some(choice=>choice.key===intent.key)) throw Error('Unknown choice');
  return {...common,command:{kind:'choose',visitId,choiceId:intent.key}};
}

/** Follow the exact persisted encounter instead of constructing local combat state. */
export function worldBattleDestination(view:AdventureView):string|null {
  const {next}=view;
  if(!['preparation','readiness','battle','battle-paused','results'].includes(next.state))return null;
  if(!next.encounter?.encounterId)return null;
  if(next.target?.kind==='results')return next.target.href;
  return savedBattleHref(next.campaignId,next.encounter.encounterId);
}
