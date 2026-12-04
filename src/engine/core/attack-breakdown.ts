/** Serializable evidence from one resolved move, not a new damage calculation. */
export type AttackBreakdown={
 actor:string;target:string;move:string;damageType?:import('../data/types').ElementalType;
 accuracy:{rolls:readonly number[];selectedIndex:number;modifier:number;bonusDice?:readonly {label:string;sides:number;value:number}[];total:number;ac:number;hit:boolean;critical:boolean;condition:string};
 damage?:{rolls:readonly {faces:readonly number[];sides:number;modifier:number;total:number}[];selectedIndex:number;subtotal:number;preTypeMultiplier?:number;typeMultiplier:number;afterType:number;final:number};
 fixedDamage?:number;
 hpRestored?:number;
 recoilDamage?:number;
 quickMovement?:number;
 effectText?:string;
 defenseReduction?:number;
 automaticHit?:boolean;
 multiHit?:{strikes:readonly AttackBreakdown[];controlRolls:readonly {kind:'count'|'continue';value:number;beforeStrike:number}[];total:number};
 targetResults?:readonly MoveTargetResolution[];
 hpLost:number;temporaryHpLost:number;
};
export type MoveTargetResolution={targetId:string;target:string;hit?:boolean;natural?:number;save?:{ability:string;total:number;dc:number;success:boolean};amount:number;hpLost:number;temporaryHpLost:number;skipped?:'target-unavailable'};
