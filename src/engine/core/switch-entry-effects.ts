import type {PokemonCombatant} from './types';
type Handoff=NonNullable<PokemonCombatant['modifiers']>[number]&{kind:'healing-wish'|'lunar-dance'};

/** Consume a pending sacrifice move when its trainer next releases a living Pokémon. */
export function applySwitchEntryEffects(incoming:PokemonCombatant,candidates:readonly PokemonCombatant[]){
 const source=candidates.flatMap(combatant=>(combatant.modifiers??[]).filter(m=>m.kind==='healing-wish'||m.kind==='lunar-dance').map(effect=>({combatant,effect:effect as Handoff})))
  .sort((a,b)=>a.combatant.id.localeCompare(b.combatant.id))[0];
 if(!source)return {incoming};
 const {effect,combatant}=source;
 const restored=effect.kind==='lunar-dance'?{...incoming,currentHP:incoming.maximumHP,temporaryHP:0,nonvolatile:undefined,volatile:[]}
  :{...incoming,currentHP:Math.min(incoming.maximumHP,incoming.currentHP+(effect.amount??0)),nonvolatile:undefined,volatile:[]};
 return {incoming:restored,sourceId:combatant.id,effect};
}
