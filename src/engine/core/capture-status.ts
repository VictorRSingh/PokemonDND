import type {NonvolatileStatus,VolatileStatus,StatusEffect,PokemonCombatant} from './types';

export type CapturedConditions={
 nonvolatile?:StatusEffect<NonvolatileStatus>;
 volatile:readonly StatusEffect<VolatileStatus>[];
};

/** Keep status and remaining duration, never stale encounter actor identities. */
export function captureConditions(target:Pick<PokemonCombatant,'nonvolatile'|'volatile'>,actors:readonly {id:string;level:number}[]):CapturedConditions{
 const nonvolatile=target.nonvolatile;
 const sourceLevel=nonvolatile?.kind==='frozen'?(nonvolatile.sourceLevel??actors.find(a=>a.id===nonvolatile.sourceId)?.level):undefined;
 if(nonvolatile?.kind==='frozen'&&(!Number.isInteger(sourceLevel)||sourceLevel!<1||sourceLevel!>20))throw Error('Frozen condition source level is unavailable.');
 return {nonvolatile:nonvolatile?{kind:nonvolatile.kind,appliedRound:0,...(sourceLevel!==undefined?{sourceLevel}:{} ),...(nonvolatile.kind==='poisoned'&&nonvolatile.poisonDamageMultiplier===2?{poisonDamageMultiplier:2}:{})}:undefined,
 volatile:target.volatile.map(effect=>({kind:effect.kind,appliedRound:0,...(effect.remainingRounds!==undefined?{remainingRounds:effect.remainingRounds}:{}),...(effect.kind==='confused'&&effect.attackBonus===2?{attackBonus:2}:{})}))};
}
export function captureAdvantage(target:Pick<PokemonCombatant,'nonvolatile'|'volatile'>){
 return !!target.nonvolatile&&['poisoned','frozen','burned','paralyzed'].includes(target.nonvolatile.kind)
 ||target.volatile.some(effect=>effect.kind==='asleep'||effect.kind==='confused');
}
