import type { AbilityKey, AbilityScores, DamageType, DiceExpression, ElementalType, MovementSpeed, PokemonInstance, MoveId } from '../data/types';

export type CombatantId = string;
export type EncounterId = string;
export type EncounterKind = 'wild' | 'trainer' | 'gym' | 'boss' | 'raid' | 'pvp' | 'custom';
export type RollMode = 'automatic' | 'digital' | 'manual';
export type RollCondition = 'normal' | 'advantage' | 'disadvantage';
export interface DiceResult {
  readonly expression: DiceExpression;
  readonly rolls: readonly number[];
  readonly total: number;
  readonly mode: RollMode;
}
export interface RulesetSnapshot {
  readonly version: 1;
  readonly initiative: 'shared' | 'individual';
  readonly battlefield: 'arena' | 'grid';
  readonly trainerParticipation: boolean;
  readonly activePokemonLimit: number;
  readonly rollMode: RollMode;
  readonly opportunityAttacks: boolean;
  readonly reactions: boolean;
  readonly trackPP: boolean;
  readonly abilities: boolean;
  readonly hiddenAbilities: boolean;
  readonly weather: boolean;
  readonly terrain: boolean;
}
export interface Position { readonly x: number; readonly y: number; readonly elevation: number }
export type NonvolatileStatus = 'poisoned' | 'frozen' | 'burned' | 'paralyzed';
export type VolatileStatus = 'asleep' | 'confused' | 'flinched';
export interface StatusEffect<T extends string> {
  readonly kind: T;
  readonly sourceId?: CombatantId;
  /** Frozen recovery DC evidence retained across capture. */
  readonly sourceLevel?: number;
  readonly appliedRound: number;
  readonly remainingRounds?: number;
  readonly attackBonus?: number; readonly doubleAttackProficiency?: boolean;
  readonly poisonDamageMultiplier?: number;
}
interface CombatantBase {
  readonly modifiers?: readonly {kind: "type-shift" | "camouflage" | "defensive-type-shift" | "reflect-type" | "ability-shift" | "growl" | "leer" | "tail-whip" | "howl" | "focus-energy" | "sand-attack" | "charm" | "harden" | "defense-curl" | "iron-defense" | "autotomize" | "rock-polish" | "bulk-up-attack" | "bulk-up-ac" | "hone-claws" | "shell-smash" | "string-shot" | "acupressure" | "power-trick" | "work-up" | "uproar" | "agility" | "aqua-ring" | "cotton-guard" | "calm-mind" | "barrier" | "safeguard" | "mist" | "tailwind" | "meditate" | "growth" | "sharpen" | "nasty-plot" | "minimize" | "coil" | "defend-order" | "dragon-dance" | "quiver-dance" | "shift-gear" | "tail-glow" | "charge" | "rage" | "acid-armor" | "cosmic-power" | "disable" | "feather-dance" | "imprison" | "taunt" | "yawn" | "exposed-next-attack" | "next-attack-bonus" | "next-attack-advantage" | "next-attack-disadvantage" | "next-offense-penalty" | "fake-tears" | "metal-sound" | "sweet-scent" | "persistent-ac-penalty" | "persistent-attack-penalty" | "all-score-boost" | "glare-immunity" | "v-create" | "superpower" | "damage-chain" | "ingrain" | "fire-spin" | "stockpile" | "aurora-veil" | "kings-shield" | "kinesis" | "geomancy" | "grapple" | "restrain" | "anchor" | "switch-lock" | "prone" | "mean-look" | "spider-web" | "mud-slap" | "mud-sport" | "water-sport" | "echoed-voice" | "power-up-punch" | "poison-gas" | "attack-recharge" | "move-recharge" | "torment" | "foresight" | "miracle-eye" | "odor-sleuth" | "lock-on" | "mind-reader" | "aromatic-mist" | "roost" | "fire-lash" | "hammer-slow" | "close-combat" | "shadow-ball" | "attack-disadvantage" | "mud-shot" | "crush-claw" | "flame-charge" | "fell-stinger" | "acid-spray" | "ability-suppression" | "cotton-spore" | "spotlight" | "clanging-scales" | "area-exposed" | "flash-blind" | "screech" | "tearful-look" | "leaf-storm" | "laser-focus" | "play-nice" | "snarl" | "magnet-rise" | "guard-split" | "guard-swap" | "guard-swap-target" | "speed-swap" | "speed-swap-target" | "follow-me" | "flower-shield" | "flower-shield-eligible" | "electroweb" | "glaciate" | "toxic-thread" | "slack-off" | "petal-dance-ready" | "petal-dance-confuse" | "infestation" | "mat-block" | "rage-powder" | "gear-up" | "gear-up-eligible" | "magnetic-flux" | "move-charge" | "hyperspace-fury" | "perish-song" | "raised" | "grounded" | "diamond-storm" | "hail" | "sandstorm" | "magma-storm" | "sludge-bomb" | "smokescreen" | "misty-terrain" | "electric-terrain" | "grassy-terrain" | "psychic-terrain" | "gravity" | "magic-room" | "embargo" | "wonder-room" | "ion-deluge" | "move-jump" | "destiny-bond" | "double-team" | "substitute" | "stat-transfer" | "transform" | "mimic" | "parting-shot" | "whirlwind" | "ethereal" | "outrage" | "shell-trap" | "berry-ward" | "telekinesis" | "healing-wish" | "lunar-dance" | "memento" | "curse" | "curse-target" | "rototiller" | "bide" | "wish" | "amnesia" | "fusion-bolt-used" | "fusion-flare-used" | "encore" | "horn-approach" | "throat-chop" | "phase-charge" | "power-split" | "power-swap" | "belly-drum" | "belly-drum-item-lock" | "leech-seed" | "vital-throw" | "burrowed"; statDelta?:import('./stat-transfer').StatDelta; sourceLevel?:number; damageBonus?:number; suppressAC?:boolean; ignoreTypeImmunity?:boolean; expiresRound: number; expiresOnTurn?:boolean; sourceId?:string; targetId?:string; amount?:number; ability?:AbilityKey; abilityId?:string; types?:readonly ElementalType[]; expiresAtEnd?:boolean; grantedTemp?:boolean; dc?:number; moveId?:string; appliedRound?:number; reach?:number; lastUseRound?:number}[];
  readonly burnedUp?:boolean;
  readonly workUpActivity?:boolean;
  readonly dodging?: boolean;
  readonly helped?: boolean;
  readonly id: CombatantId;
  readonly sideId: string;
  readonly name: string;
  readonly level: number;
  readonly abilityScores: AbilityScores;
  readonly armorClass: number;
  readonly maximumHP: number;
  readonly currentHP: number;
  readonly temporaryHP: number;
  readonly speed: MovementSpeed;
  readonly position?: Position;
}
export interface TrainerCombatant extends CombatantBase { readonly kind: 'trainer'; readonly campaignCharacterId?: string; readonly potions?: number }
export interface PokemonCombatant extends CombatantBase {
  readonly kind: 'pokemon';
  readonly pokemon: PokemonInstance;
  readonly trainerId?: CombatantId;
  readonly deployment: 'active' | 'recalled';
  readonly nonvolatile?: StatusEffect<NonvolatileStatus>;
  readonly paralysisBlocked?: boolean;
  readonly actionForfeited?: boolean;
  readonly statusGrace?: Readonly<Partial<Record<NonvolatileStatus | VolatileStatus, number>>>;
  readonly attemptedDefensiveReactions?: readonly ('detect'|'protect'|'endure'|'baneful-bunker'|'spiky-shield'|'kings-shield'|'wide-guard')[];
  readonly trainerControlLevel?:number;
  readonly sketchedMoveId?:string;
  readonly transformOriginal?:import('./transform').TransformOriginal;
  readonly mimicSlot?:import('./mimic').MimicSlot;
  readonly delegatedMoveSlot?:{readonly moveId:string;readonly sourceMoveId:string};
  readonly substituteAttempted?:boolean;
  readonly destinyBondFaint?: import('./destiny-bond').DestinyBondFaint;
  readonly helpingHand?: import('./helping-hand').HelpingHandGrant;
  readonly consumedHeldItem?:import('./berry-effects').ConsumedHeldItem;
  readonly wildEscapeCredit?:boolean;
  readonly afterYouTargetId?:string;
  readonly roarOfTime?:{readonly turn:number;readonly remaining:number;readonly targetIds:readonly string[]};
  readonly moveSwitchRequest?:{readonly targetId:string;readonly kind:'self'|'forced'|'baton';readonly sourceLevel?:number};
  readonly damageHistory?: import('./damage-history').DamageHistory;
  readonly lastFinishedTurn?: number;
  readonly enteredTurn?: number;
  readonly lastAttackHit?: boolean;
  readonly lastMeleeAttackTurn?: number;
  readonly lastMove?:import('./move-history').LastMove;
  readonly lastActionMove?:import('./move-history').LastActionMove;
  readonly usedMoveIds?: readonly string[];
  readonly openingGuardUsed?: boolean;
  readonly pledgeHits?: import('./attack-history').PledgeHits;
  readonly volatile: readonly StatusEffect<VolatileStatus>[];
}
export type Combatant = TrainerCombatant | PokemonCombatant;
/** A shared slot can contain a trainer and multiple active Pokémon. */
export interface InitiativeSlot { readonly id: string; readonly combatantIds: readonly CombatantId[]; readonly initiative: number }
export interface TurnResources { readonly actionAvailable: boolean; readonly bonusActionAvailable: boolean }
export interface TurnState {
  readonly round: number;
  readonly slotIndex: number;
  readonly resources: TurnResources;
  /** Pokémon released after this turn started; status ticks begin on their next full turn. */
  readonly releasedIds?: readonly CombatantId[];
  readonly disengagedIds?: readonly CombatantId[];
  readonly movementRemaining: Readonly<Record<CombatantId, number>>;
  readonly movementDebt?: Readonly<Record<CombatantId, number>>;
  readonly dashCount?: Readonly<Record<CombatantId, number>>;
}
export type BattleResult = { readonly kind: "victory"; readonly winner: string } | { readonly kind: "draw" | "terminated"; readonly winner: null };
export interface EncounterState {
  readonly initiativeReversal?: import('./initiative-order').InitiativeReversal;
  readonly initiativeQuashRound?: number;
  readonly battleMoneyEffects?: import('./battle-money').BattleMoneyEffects;
  readonly difficultyOverride?: "campaign"|"easy"|"normal"|"hard";
  readonly hybridDice?: boolean;
  readonly environment?: import('./environment').Environment;
  readonly environmentEvents?: readonly string[];
  readonly poisonClouds?:readonly import('./area-moves').PoisonCloud[];
  readonly zones?:readonly import('./persistent-zones').PersistentZone[];
  readonly concentrationEvents?: readonly string[];
  readonly battlefieldTerrain?: Readonly<Record<string, string>>;
  readonly campaignId?: string;
  readonly result?: BattleResult;
  readonly id: EncounterId;
  readonly kind: EncounterKind;
  readonly status: 'setup' | 'active' | 'paused' | 'completed';
  readonly version: number;
  readonly rules: RulesetSnapshot;
  readonly combatants: readonly Combatant[];
  readonly initiative: readonly InitiativeSlot[];
  readonly turn?: TurnState;
  readonly turnNumber?: number;
  readonly reactionAvailable: Readonly<Record<CombatantId, boolean>>;
  readonly rngState: string;
}
interface CommandBase { readonly id: string; readonly encounterId: EncounterId; readonly expectedVersion: number; readonly actorId: CombatantId }
export type CombatCommand = CommandBase & (
  | { readonly kind: 'use-move'; readonly moveId: MoveId; readonly targetIds: readonly CombatantId[]; readonly movePower?: AbilityKey }
  | { readonly kind: 'move'; readonly destination: Position }
  | { readonly kind: 'switch'; readonly outgoingId: CombatantId; readonly incomingId: CombatantId }
  | { readonly kind: 'end-turn' }
);
interface EventBase { readonly id: string; readonly commandId: string; readonly sequence: number }
export type CombatEvent = EventBase & (
  | { readonly kind: 'roll'; readonly actorId: CombatantId; readonly result: DiceResult }
  | { readonly kind: 'damage'; readonly targetId: CombatantId; readonly amount: number; readonly damageType: DamageType }
  | { readonly kind: 'healing'; readonly targetId: CombatantId; readonly amount: number }
  | { readonly kind: 'turn-ended'; readonly slotId: string }
  | { readonly kind: 'manual-resolution-required'; readonly reason: string }
);
export type CommandResult =
  | { readonly ok: true; readonly state: EncounterState; readonly events: readonly CombatEvent[] }
  | { readonly ok: false; readonly code: 'invalid-command' | 'stale-version' | 'unsupported' | 'invalid-state'; readonly message: string };
