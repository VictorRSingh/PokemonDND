import type {PokemonCombatant,EncounterState} from '../../types';
type Modifier=NonNullable<PokemonCombatant['modifiers']>[number];
type Kind=Modifier['kind'];
export function grantTimed(p:PokemonCombatant,modifier:Modifier,replace=true){
 return {...p,modifiers:[...(p.modifiers??[]).filter(m=>!replace||m.kind!==modifier.kind||m.targetId!==modifier.targetId),modifier]};
}
export function nextOwnRound(s:EncounterState,p:PokemonCombatant){
 const index=s.initiative.findIndex(slot=>slot.combatantIds.includes(p.id));
 return s.turn!.round+(index>s.turn!.slotIndex?0:1);
}
export function throughNextTurn(p:PokemonCombatant,s:EncounterState,kind:Kind,extra:Partial<Modifier>={}){
 return grantTimed(p,{kind,expiresRound:nextOwnRound(s,p),expiresOnTurn:true,expiresAtEnd:true,...extra});
}
