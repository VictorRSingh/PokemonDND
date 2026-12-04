import { recordActivity } from '../../advanced-modifiers';
import type { SupportEffectContext, SupportEffectResult } from '../definitions/custom-support-types';

export function prepareAim(effect: SupportEffectContext, kind: 'lock-on'|'mind-reader'): SupportEffectResult {
 const { context: { s, target, definition }, next } = effect;
 let { caster, recipient } = effect;
 caster={...recordActivity(caster),modifiers:[...(caster.modifiers??[]).filter(m=>m.kind!=='lock-on'&&m.kind!=='mind-reader'),{kind,expiresRound:s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true,...(kind==='lock-on'?{targetId:target.id}:{})}]};
 if(recipient.id===caster.id)recipient=caster;
 return { next, caster, recipient, message:definition.name+' prepares one guaranteed attack roll on your next turn' };
}
