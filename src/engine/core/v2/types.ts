import type {MoveReactionChoice,MoveReactionOffer} from '../move-reactions';
import type { CombatAction, Selection } from '../persistent-combat';
import type { EncounterState, PokemonCombatant, Position, RulesetSnapshot } from '../types';

export type V2Side = 'side-0' | 'side-1';
export type V2Rules = Omit<RulesetSnapshot, 'activePokemonLimit' | 'initiative' | 'battlefield' | 'trainerParticipation'> & {
  readonly initiative: 'individual';
  readonly battlefield: 'grid';
  readonly trainerParticipation: false;
};

export interface V2Policies {
  readonly allowAdditionalDeployment: boolean;
  readonly bagAccess: boolean;
  readonly activeLimitPerTeam?: number;
  readonly activeLimitPerSide?: number;
  readonly spawnCells: Readonly<Partial<Record<V2Side, readonly Position[]>>>;
}

export interface V2Team {
  readonly id: string;
  readonly memberId: string;
  readonly trainerName: string;
  readonly sideId: 'side-0';
}

export interface V2Entry {
  readonly initiative: number;
  readonly eligibleRound: number;
  readonly lastTurnRound?: number;
}

export interface V2Pokemon extends Omit<PokemonCombatant, 'trainerId' | 'sideId'> {
  readonly trainerId?: never;
  readonly sideId: V2Side;
  readonly teamId?: string;
  readonly entry?: V2Entry;
}

export type V2PendingMoveReaction={
 readonly command:V2ReactionTrigger;
 readonly offer:MoveReactionOffer;
 readonly choices:readonly MoveReactionChoice[];
 readonly faces:readonly (number|null)[];
};
export interface V2Encounter extends Omit<EncounterState, 'rules' | 'combatants'> {
  readonly modelVersion: 2;
  readonly campaignId: string;
  readonly rules: V2Rules;
  readonly policies: V2Policies;
  readonly teams: readonly V2Team[];
  readonly combatants: readonly V2Pokemon[];
  readonly round: number;
  readonly nextIndex: number;
  readonly nextOpponentId: number;
  readonly pendingMoveReaction?:V2PendingMoveReaction;
  readonly pendingMoveSwitches?: readonly {readonly targetId:string;readonly kind:'self'|'forced'|'baton';readonly sourceLevel?:number}[];
  readonly afterYouResume?:{readonly actorId:string;readonly targetId:string;readonly turn:NonNullable<EncounterState['turn']>;readonly parent?:V2Encounter['afterYouResume']};
  readonly pendingReplacements: readonly string[];
}

/** Shared terminal gate for victory-only reward settlement. */
export function hasV2SideVictory(state:Pick<V2Encounter,'status'|'result'>,side:V2Side){
  return state.status==='completed'&&state.result?.kind==='victory'&&state.result.winner===side;
}

export type PublicV2Encounter = Omit<V2Encounter, 'rngState'>;

export type V2Command =
  | {action:'escape';actorId:string}
  | Exclude<CombatAction, { action: 'trainer' | 'register' }>
  | { action: 'register'; side: 0 | 1; selection: Selection; reserve?: boolean }
  | {action:'move-reaction';actorId:string;moveId?:string}
  | {action:'use-potion';actorId:string;targetId:string;item?:import('../shop-items').MedicineId}
  | {action:'capture';actorId:string;targetId:string;ball:import('../handbook-capture').BallId}
  | { action: 'encounter-policy'; policies: Partial<V2Policies> }
  | { action: 'replace-fainted'; outgoingId: string; incomingId: string; position?: Position }
  | { action:'resolve-move-switch'; outgoingId:string; incomingId?:string }
  | { action: 'decline-replacement'; outgoingId: string }
  | { action: 'deploy'; actorId: string; incomingId: string; position: Position };

const reactionTriggers=['attack','ai','move','end-turn','switch','replace-fainted','resolve-move-switch','decline-replacement','use-potion','escape'] as const;
type V2ReactionTrigger=Extract<V2Command,{action:(typeof reactionTriggers)[number]}>;
export function isV2ReactionTrigger(command:V2Command):command is V2ReactionTrigger{
 return reactionTriggers.some(action=>action===command?.action);
}

export interface V2Events {
  readonly attackBreakdown?:import('../attack-breakdown').AttackBreakdown;
  readonly targetResults?:readonly import('../attack-breakdown').MoveTargetResolution[];
  readonly item?:{item:import('../shop-items').MedicineId;targetId:string;healed:number};
  readonly capture?:{targetId:string;ball:import('../handbook-capture').BallId;dc:number;total:number;success:boolean;advantage?:boolean};
  readonly entries: readonly {actorId: string; initiative: number; eligibleRound: number; rolled: boolean; position: Position}[];
}
