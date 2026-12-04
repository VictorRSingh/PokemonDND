import type {Combatant} from './types';

// Explicit handbook sound-producing moves, not a substring match during combat.
export const soundMoveIds:readonly string[]=Object.freeze(['boomburst','bug-buzz','chatter','clanging-scales','disarming-voice','echoed-voice','eerie-impulse','extrasensory','grass-whistle','growl','heal-bell','howl','hyper-voice','metal-sound','noble-roar','overheat','perish-song','relic-song','roar','roar-of-time','round','screech','sing','snore','sonic-boom','sparkling-aria','supersonic','synchronoise','uproar','water-pulse']);
export function soundMoveBlocked(actor:Combatant,moveId:string){return !!actor.modifiers?.some(m=>m.kind==='throat-chop')&&soundMoveIds.includes(moveId);}
