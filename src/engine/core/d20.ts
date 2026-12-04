import { rollDice, recordManualRoll, validateDiceExpression } from './dice';
import { diceLabel,claimOptionalBonus,type OptionalBonus } from './random';
import type { RandomSource } from './random';
import type { RollCondition } from './types';
export interface RollSources { readonly advantage?: readonly string[]; readonly disadvantage?: readonly string[]; readonly bonusDice?:readonly {label:string;sides:number;optional?:OptionalBonus}[] }
export function resolveRollCondition(sources: RollSources = {}): RollCondition {
  const a = !!sources.advantage?.length, d = !!sources.disadvantage?.length;
  return a === d ? 'normal' : a ? 'advantage' : 'disadvantage';
}
function prepare(modifier: number, sources: RollSources) {
  const condition = resolveRollCondition(sources);
  validateDiceExpression({count:1,sides:20,modifier});
  const bonuses=(sources.bonusDice??[]).filter(b=>!b.optional),optional=(sources.bonusDice??[]).filter(b=>!!b.optional);
  for(const b of bonuses)validateDiceExpression({count:1,sides:b.sides,modifier:0});
  return {condition, expression:{count:condition === 'normal' ? 1 : 2,sides:20,modifier:0}, bonuses,optional,sources:Object.freeze({advantage:Object.freeze([...(sources.advantage ?? [])]),disadvantage:Object.freeze([...(sources.disadvantage ?? [])])})};
}
function finish(p: ReturnType<typeof prepare>, modifier: number, dice: ReturnType<typeof rollDice>,bonusDice:readonly {label:string;sides:number;value:number}[]=[]) {
  const natural = p.condition === 'advantage' ? Math.max(...dice.rolls) : Math.min(...dice.rolls);
  return Object.freeze({condition:p.condition,sources:p.sources,rolls:dice.rolls,selectedIndex:dice.rolls.indexOf(natural),natural,modifier,total:natural+modifier+bonusDice.reduce((sum,b)=>sum+b.value,0),mode:dice.mode,...(bonusDice.length?{bonusDice}:{})});
}
export type D20Result = ReturnType<typeof finish>;
export function rollD20(modifier: number, random: Pick<RandomSource,'nextInt'>, sources: RollSources = {}, mode: 'automatic' | 'digital' = 'automatic'): D20Result {
  const p = prepare(modifier,sources);
  const dice=diceLabel(`${p.condition} d20 (${modifier>=0?'+':''}${modifier})`,()=>rollDice(p.expression,random,mode));
  const bonusDice=p.bonuses.map(b=>({...b,value:diceLabel(b.label+' bonus d'+b.sides,()=>rollDice({count:1,sides:b.sides,modifier:0},random,mode)).total}));
  for(const b of p.optional)if(b.optional&&claimOptionalBonus(b.optional))bonusDice.push({label:b.label,sides:b.sides,value:diceLabel(b.label+' bonus d'+b.sides,()=>rollDice({count:1,sides:b.sides,modifier:0},random,mode)).total});
  return finish(p,modifier,dice,bonusDice);
}
export function recordManualD20(modifier: number, rolls: readonly number[], sources: RollSources = {}): D20Result {
  const p = prepare(modifier,sources);
  if(rolls.length!==p.expression.count+p.bonuses.length)throw Error('Invalid number of manual d20 or bonus dice');
  const dice=recordManualRoll(p.expression,rolls.slice(0,p.expression.count));
  return finish(p,modifier,dice,p.bonuses.map((b,i)=>({...b,value:recordManualRoll({count:1,sides:b.sides,modifier:0},[rolls[p.expression.count+i]]).total})));
}
