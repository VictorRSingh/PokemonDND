import type {Combatant,PokemonCombatant} from '../../types';
export const bindingActions=['remove-web','warm-up','remove-threads'] as const;
export type BindingAction=typeof bindingActions[number];
export type BindingKind='electroweb'|'glaciate'|'toxic-thread';
export const bindingKind=(action:BindingAction):BindingKind=>action==='remove-web'?'electroweb':action==='warm-up'?'glaciate':'toxic-thread';
export const bindingLabel=(action:BindingAction)=>action==='remove-web'?'Remove electric webs':action==='warm-up'?'Warm up':'Remove toxic threads';
export function bindingPenalty(p:Combatant){return (p.modifiers??[]).reduce((n,m)=>n+(m.kind==='electroweb'||m.kind==='glaciate'?5:m.kind==='toxic-thread'?(m.amount??10):0),0);}
export function releaseBindings<T extends PokemonCombatant>(p:T,kinds:readonly string[]):T{
 const cure=kinds.includes('toxic-thread')&&p.modifiers?.some(m=>m.kind==='toxic-thread')&&p.nonvolatile?.kind==='poisoned';
 return {...p,modifiers:p.modifiers?.filter(m=>!kinds.includes(m.kind)),...(cure?{nonvolatile:undefined,statusGrace:{...p.statusGrace,poisoned:1}}:{})};
}
export const spinBindings=['grapple','restrain','anchor','spider-web','string-shot','electroweb','toxic-thread','cotton-spore','leech-seed'] as const;
