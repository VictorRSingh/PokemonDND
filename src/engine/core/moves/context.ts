import type { GameDataRegistry } from "../../data/registry";
import type { AbilityKey, PokemonSpeciesDefinition } from "../../data/types";
import type { EncounterState, PokemonCombatant, Position } from "../types";
import type { BuffChoice } from "../special-moves";
import type { SelectMoveReaction } from "../move-reactions";
import type { RandomSource } from "../random";
import type { DirectMoveRule } from "./definitions";
type NormalizedMove = NonNullable<ReturnType<GameDataRegistry["getMove"]>>;
export type BattleMoveInput={actorId:string;targetId:string;targetIds?:readonly string[];moveId:string;movePower?:AbilityKey;buffChoice?:BuffChoice;damageTypeChoice?:import('../../data/types').ElementalType;defensiveTypeChoice?:import('../../data/types').ElementalType;areaPoint?:Position;selectMoveReaction?:SelectMoveReaction;manualAttack?:readonly number[];manualDamage?:readonly (readonly number[])[];manualConfusion?:number;reaction?:boolean;meFirstCopy?:boolean;manualSleep?:number;manualAbility?:number;declineAbility?:boolean;manualSequence?:readonly (number|null)[]};
export interface MoveContext {
 s: EncounterState; next: EncounterState; v: number; registry: GameDataRegistry;
 input: BattleMoveInput; actor: PokemonCombatant; acting: PokemonCombatant; target: PokemonCombatant;
 chargeRelease?: boolean;
 reactionAlreadyPaid?: boolean;
 definition: NormalizedMove; species: PokemonSpeciesDefinition; defender: PokemonSpeciesDefinition;
 rng: RandomSource; penaltySources: string[]; useForesight: boolean; completeOnOutcome: boolean;
}
export interface DirectMoveContext extends MoveContext {
 handler: DirectMoveRule; struggle: boolean; continuation: boolean; bonusContinuation: boolean;
 repeatEffect?: NonNullable<PokemonCombatant["modifiers"]>[number];
 cover: "none"|"half"|"three-quarters"; attackPosition?: Position; quickPath: Position[]; meleeReach: number;
}
