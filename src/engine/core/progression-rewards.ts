import {handbookBattleXp} from './handbook-xp';
import { getLevelHpGain } from './hit-points';
import { createRandom } from './random';
import { validateLevel } from './progression';
import type { PokemonSpeciesDefinition } from '../data/types';
import type { ProgressionPolicy } from './progression-policy';

/** JOEtheDM, Generations I–VII, seventh edition, p. 15. Advancement thresholds, not encounter awards. */
export const handbookPokemonThresholds = Object.freeze([
  0,200,800,2000,6000,12000,20000,30000,44000,62000,82000,104000,128000,158000,194000,
  234000,278000,326000,382000,450000,
]);
export const pokemonMoveChoiceLevels = Object.freeze([2,6,10,14,18]);
export type DefeatedPokemon = { speciesId:string; speciesRating:number; level:number };
export type ProgressionRules = {
  version:string;
  pokemon?: {
    thresholds:readonly number[];
    award:(defeated:readonly DefeatedPokemon[],participantTrainers:number)=>number|undefined;
  };
  trainer?: { thresholds:readonly number[]; skillChoiceLevels:readonly number[] };
};

/** An edition table alone cannot enable campaign grants. Approval of the allocation and trainer-XP adapters is pending. */
export function availableProgressionRules(): ProgressionRules | undefined {
  return {version:'gen-vii-xp-sr0.125-6-v1',pokemon:{thresholds:handbookPokemonThresholds,award:(defeated,trainers)=>{if(trainers!==1)return undefined;const amounts=defeated.map(p=>handbookBattleXp(p.level,p.speciesRating));return amounts.some(n=>n===undefined)?undefined:amounts.reduce<number>((sum,n)=>sum+(n??0),0);}}};
}

export function levelAfterAward(anchorLevel:number,earned:number,currentLevel:number,thresholds:readonly number[]) {
  validateLevel(anchorLevel);
  validateLevel(currentLevel);
  if (!Number.isSafeInteger(earned)||earned<0 || thresholds.length!==20 || thresholds[0]!==0
    || thresholds.some((value,index)=>!Number.isSafeInteger(value)||value<0||index>0&&value<=thresholds[index-1]))
    throw Error('Invalid progression table or XP total.');
  const effective=thresholds[anchorLevel-1]+earned;
  if (!Number.isSafeInteger(effective)) throw Error('Progression XP exceeds supported range.');
  let level=currentLevel;
  while (level<20 && thresholds[level]<=effective) level++;
  return level;
}

export function reserveAward(full:number,basisPoints:number) {
  if (!Number.isInteger(full)||full<0||full>2147483647||!Number.isInteger(basisPoints)||basisPoints<0||basisPoints>10000)
    throw Error('Invalid battle XP allocation.');
  return Math.floor(full*basisPoints/10000);
}

export function growthAcrossLevels(species:PokemonSpeciesDefinition,constitution:number,before:number,after:number,
  method:ProgressionPolicy['hpGrowth'],seed:number) {
  if (after===before) return 0;
  if (species.hitDie.kind!=='die') return null;
  let total=0;
  for (let level=before+1;level<=after;level++) total+=getLevelHpGain(species.hitDie,constitution,method,createRandom((seed^Math.imul(level,0x9e3779b9))>>>0)).gain;
  return total;
}
