import type { D20Result } from '../../d20';
import type { AbilityKey } from '../../../data/types';
import type { MoveContext } from '../context';
import type { SupportRule } from '../../support-moves';
import type { EncounterState, PokemonCombatant } from '../../types';

/** Effect receives already-debited PP and a validated command. It cannot commit a turn. */
export interface SupportEffectContext {
 context: MoveContext;
 next: EncounterState;
 caster: PokemonCombatant;
 recipient: PokemonCombatant;
}
export interface SupportEffectResult {
 next: EncounterState;
 caster: PokemonCombatant;
 recipient: PokemonCombatant;
 message: string;
 save?: {roll:D20Result;dc:number;success:boolean;ability:AbilityKey};
}
export interface CustomSupportDefinition {
 id: string;
 rule: SupportRule;
 resolve(effect: SupportEffectContext): SupportEffectResult;
}
