import type { DirectMoveRule } from './definitions';

/** Selection counts are attacks/projectiles, not distinct creatures. Repeated IDs are meaningful. */
export const chosenTargetMoves: Readonly<Record<string,{count:number;minimumCount?:number;countByLevel?:readonly [number,number,number,number];distinct:boolean}>> = Object.freeze({
  swift:{count:2,countByLevel:[2,4,5,6],distinct:false},
  'dual-chop':{count:2,distinct:false},
  'gear-grind':{count:2,distinct:false},
  'fire-blast':{count:2,minimumCount:1,distinct:true},
  'hyperspace-fury':{count:3,countByLevel:[3,4,5,6],distinct:false},
  'origin-pulse':{count:3,distinct:false},
  'precipice-blades':{count:3,distinct:false},
  'twineedle':{count:2,distinct:false},
  'zing-zap':{count:2,distinct:true},
});
export function chosenTargetCount(moveId:string,level:number){const rule=chosenTargetMoves[moveId];if(!rule)return undefined;const bands=rule.countByLevel;return bands?bands[level>=17?3:level>=10?2:level>=5?1:0]:rule.count;}
export function chosenTargetMinimum(moveId:string,level:number){const rule=chosenTargetMoves[moveId];return rule?.minimumCount??chosenTargetCount(moveId,level);}

export const multiTargetDirectRules: Readonly<Record<string,DirectMoveRule>> = Object.freeze({
  swift:{range:60,dice:['1d4','1d4','1d4','1d4'],type:'normal',noMoveBonus:true,guaranteed:true},
  'fire-blast':{range:40,dice:['3d6','3d8','6d6','7d8'],type:'fire',save:{ability:'dex',kind:'burned',mode:'damage'},saveMargin:5},
  'hyperspace-fury':{range:60,dice:['1d6','1d6','1d6','1d6'],type:'dark',noMoveBonus:true,guaranteed:true,bypassAvoidance:true,hyperspaceFury:true},
  'twineedle':{range:40,dice:['1d4','2d4','1d12','4d4'],type:'bug',status:{kind:'poisoned',threshold:19,onMiss:true}},
  'zing-zap':{range:30,dice:['1d10','2d8','4d6','6d6'],type:'electric',status:{kind:'flinched',threshold:18,onMiss:true}},
});
