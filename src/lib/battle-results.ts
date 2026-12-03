import type { AdventureBattleOrigin } from './adventure-view';
import type { EncounterState } from '@/engine/core/types';
import type { PublicV2Encounter } from '@/engine/core/v2/types';
import type { summarizeEncounter } from '@/engine/core/encounter-history';

export type Summary = ReturnType<typeof summarizeEncounter>;
export type JournalRow = { id:string; createdAt:string; source:'legacy'|'authoritative'; summary:Summary; kind?:string|null; title?:string|null; xp?:number; captures?:number; portraits?:Record<string,number> };
export type JournalTotals={completed:number;victory:number;defeat:number;draw:number;terminated:number;unknown:number;captures:number;xp:number};
export type RecordedEvent = { version:number; kind:string; details:unknown };
export type BattleArchive = { capabilities?:{player:boolean;owner:boolean;dm:boolean};campaignName:string; entry:JournalRow|null; state:EncounterState|PublicV2Encounter|null; events:RecordedEvent[]; createdAt?:string; completedAt?:string; trainerOwners?:Record<string,string>; adventure?:AdventureBattleOrigin };
export const outcomeLabels = { victory:'Victory', defeat:'Defeat', terminated:'GM-ended', draw:'Draw', unknown:'Outcome unavailable', unfinished:'Battle in progress' };
export function outcome(result?: Summary['result'], status='completed'): keyof typeof outcomeLabels {
  if(status!=='completed')return 'unfinished';
  if(result?.kind==='victory')return result.winner==='side-0'?'victory':result.winner==='side-1'?'defeat':'unknown';
  if(result?.kind==='draw'||result?.kind==='terminated')return result.kind;
  return 'unknown';
}
export function encounterTitle(kind?:string|null) {
  return kind ? kind.replace(/^./,character=>character.toUpperCase())+' encounter' : 'Encounter record';
}
export function resultsHref(campaign:string,id:string) {return '/campaigns/'+encodeURIComponent(campaign)+'/encounters/'+encodeURIComponent(id)+'/results';}
export function eventDetail(details:unknown) {
  return details&&typeof details==='object'?details as {attackBreakdown?:import('@/engine/core/attack-breakdown').AttackBreakdown;message?:string; rolls?:{label:string; max:number; value:number; roller?:string}[]; command?:{actorId?:string};capture?:{targetId:string;success:boolean;dc:number;total:number};caughtPokemonId?:string;moneyReward?:number;rewards?:{pokemonId:string;name:string;xp:number;before:number;after:number}[]}:{};
}
export function recordedEvents(events:readonly RecordedEvent[]) {
  return [...new Map(events.map(event=>[event.version,event])).values()].sort((a,b)=>a.version-b.version);
}
export function capturedTargets(events:readonly RecordedEvent[]){return new Set(recordedEvents(events).flatMap(event=>{const detail=eventDetail(event.details);return event.kind==='capture'&&detail.capture?.success===true&&typeof detail.capture.targetId==='string'&&typeof detail.caughtPokemonId==='string'?[detail.capture.targetId]:[]}));}
export function combatContributions(events:readonly RecordedEvent[],knownIds:ReadonlySet<string>) {
  const counts=new Map<string,number>();
  for(const event of recordedEvents(events)){
    const id=eventDetail(event.details).command?.actorId;
    if(!id||!knownIds.has(id)||!['attack','trainer','move','switch','deploy','dash','dodge','disengage','ai','ruling','capture'].includes(event.kind))continue;
    counts.set(id,(counts.get(id)??0)+1);
  }
  return counts;
}

export function archiveDate(input?:string, dateOnly=false) {
  if(!input)return undefined;
  const date=new Date(input);
  if(Number.isNaN(date.getTime()))return undefined;
  return dateOnly?date.toLocaleDateString():date.toLocaleString();
}
export function archivedParty(summary?:Summary) {
  return Array.isArray(summary?.participants)?summary.participants:[];
}
export function archivedLog(summary?:Summary) {
  return Array.isArray(summary?.log)?summary.log:[];
}
