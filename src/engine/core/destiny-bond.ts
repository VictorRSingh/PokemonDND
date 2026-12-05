import type {EncounterState,PokemonCombatant} from './types';
import type {DamageType} from '../data/types';
export interface DestinyBondFaint {readonly amount:number;readonly type:DamageType}
export function markDestinyBondFaint(p:PokemonCombatant,next:PokemonCombatant,amount:number,type:DamageType='typeless'):PokemonCombatant{
 return p.currentHP>0&&next.currentHP===0&&amount>0&&p.modifiers?.some(m=>m.kind==='destiny-bond')?{...next,destinyBondFaint:{amount,type}}:next;
}
/** Resolve each linked faint once. Fixed damage uses the actual triggering damage, not a new attack roll. */
export function resolveDestinyBonds(s:EncounterState):EncounterState{
 let combatants=[...s.combatants],events=[...(s.concentrationEvents??[])];
 for(;;){
  const owner=combatants.find((p):p is PokemonCombatant=>p.kind==='pokemon'&&!!p.destinyBondFaint);
  if(!owner)break;
  const {destinyBondFaint:faint,...rest}=owner;
  const bonds=owner.modifiers?.filter(m=>m.kind==='destiny-bond')??[];
  combatants=combatants.map(p=>p.id===owner.id?{...rest,modifiers:owner.modifiers?.filter(m=>m.kind!=='destiny-bond')}:p);
  for(const bond of bonds){
   const target=combatants.find(p=>p.id===bond.targetId);
   if(target?.kind!=='pokemon'||target.currentHP<=0)continue;
   const amount=faint!.amount*2,absorbed=Math.min(target.temporaryHP,amount);
   const hurt=markDestinyBondFaint(target,{...target,temporaryHP:target.temporaryHP-absorbed,currentHP:Math.max(0,target.currentHP-(amount-absorbed))},amount,faint!.type);
   combatants=combatants.map(p=>p.id===target.id?hurt:p);
   events.push(owner.name+' Destiny Bond dealt '+amount+' '+faint!.type+' damage to '+target.name);
  }
 }
 return {...s,combatants,...(events.length?{concentrationEvents:events}:{})};
}
