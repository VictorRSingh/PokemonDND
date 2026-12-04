import type {DamageType} from '../data/types';
export type MultiHitRule={kind:'roster';moveBonus:true}|{kind:'barrage';moveBonus:false}|{kind:'chain';moveBonus:true}|{kind:'fixed';count:number;moveBonus:boolean;stopOnMiss?:boolean};
type Spec={range:number;type:DamageType;dice:readonly string[];multi:MultiHitRule;status?:{kind:'flinched';threshold:number;onMiss?:boolean}};
const short=['1d4','1d6','1d8','2d6'],long=['1d4','2d4','1d12','4d4'],kicks=['1d6','1d10','2d8','5d4'];
const chain=(range:number,type:DamageType,dice:readonly string[]):Spec=>({range,type,dice,multi:{kind:'chain',moveBonus:true}});
const fixed=(range:number,type:DamageType,dice:readonly string[],count:number,moveBonus=true,stopOnMiss=false):Spec=>({range,type,dice,multi:{kind:'fixed',count,moveBonus,stopOnMiss}});
/** Explicit reviewed single-target moves. Split-target and across-turn combos are separate mechanics. */
export const multiHitMoves:Readonly<Record<string,Spec>>=Object.freeze({
 barrage:{range:30,type:'normal',dice:['1d4','1d6','2d4','2d6'],multi:{kind:'barrage',moveBonus:false}},
 bubble:fixed(60,'water',['1d4','1d8','2d6','3d6'],3,false),
 'arm-thrust':chain(5,'fighting',short),'bone-rush':chain(5,'ground',long),'bullet-seed':chain(30,'grass',long),'comet-punch':chain(5,'normal',short),'double-slap':chain(5,'normal',short),'fury-attack':chain(5,'normal',short),'fury-swipes':chain(5,'normal',short),'icicle-spear':chain(20,'ice',long),'pin-missile':chain(60,'bug',long),'rock-blast':chain(30,'rock',long),'spike-cannon':chain(60,'normal',long),'tail-slap':chain(5,'normal',long),'water-shuriken':chain(50,'water',short),
 bonemerang:fixed(80,'ground',['1d4','1d6','2d4','3d4'],2),'double-hit':fixed(5,'normal',kicks,2),'double-kick':fixed(5,'fighting',kicks,2),'triple-kick':fixed(5,'fighting',short,3,true,true),
 'double-iron-bash':{...fixed(5,'steel',['1d6','2d6','4d4','3d10'],2),status:{kind:'flinched',threshold:16,onMiss:true}}
});
