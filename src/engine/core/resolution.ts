import type { DamageType, PokemonSpeciesDefinition, DiceExpression } from '../data/types';
import type { D20Result } from './d20';
import { rollDice, recordManualRoll } from './dice';
import { diceLabel } from './random';
import type { RandomSource } from './random';
export function resolveAttack(roll:D20Result, ac:number, criticalThreshold=20) {
 if(!Number.isSafeInteger(ac)||ac<1||!Number.isInteger(criticalThreshold)||criticalThreshold<2||criticalThreshold>20) throw new Error('Invalid attack parameters');
 const hit=roll.natural!==1&&(roll.natural===20||roll.total>=ac); return Object.freeze({hit,critical:hit&&roll.natural>=criticalThreshold,roll,ac});
}
export function resolveSave(roll:D20Result,dc:number){if(!Number.isSafeInteger(dc))throw new Error('Invalid DC');return Object.freeze({success:roll.total>=dc,roll,dc});}
export function typeMultiplier(type:DamageType,species:Pick<PokemonSpeciesDefinition,'immunities'|'resistances'|'vulnerabilities'>):number {
 if(type==='typeless')return 1; if(species.immunities.includes(type))return 0; return (species.resistances.includes(type)?0.5:1)*(species.vulnerabilities.includes(type)?2:1);
}
export function resolveDamage(expression:DiceExpression, bonus:number, multiplier:number, critical:boolean, random:Pick<RandomSource,'nextInt'>, options:{preTypeMultiplier?:number;burned?:boolean;half?:boolean;manual?:readonly (readonly number[])[];digital?:boolean}={}) {
 if(!Number.isSafeInteger(bonus)||![0,0.5,1,2].includes(multiplier))throw new Error('Invalid damage parameters');
 const expr={...expression,count:expression.count*(critical?2:1),modifier:expression.modifier+bonus};
 const count=options.burned?2:1;if(options.manual&&options.manual.length!==count)throw new Error('Incorrect manual damage rolls');
 const rolls=Array.from({length:count},(_,i)=>options.manual?recordManualRoll(expr,options.manual[i]):diceLabel(`Damage ${expr.count}d${expr.sides} (${expr.modifier>=0?'+':''}${expr.modifier})${critical?' · critical':''}`,()=>rollDice(expr,random,options.digital?'digital':'automatic')));
 const subtotal=Math.max(0,Math.min(...rolls.map(r=>r.total))),preTypeMultiplier=options.preTypeMultiplier??1;if(![0.5,1,2,3].includes(preTypeMultiplier))throw Error('Invalid pre-type multiplier');return Object.freeze({rolls:Object.freeze(rolls),subtotal,multiplier,...(preTypeMultiplier!==1?{preTypeMultiplier}:{}),amount:Math.floor(Math.floor(subtotal*(options.half?0.5:1)*preTypeMultiplier)*multiplier)});
}

/** Flat damage formulas do not consume dice; their explicit critical multiplier applies before type. */
export function resolveFixedDamage(base:number,multiplier:number,critical:boolean):ReturnType<typeof resolveDamage>{
 if(!Number.isSafeInteger(base)||base<0||![0,0.5,1,2].includes(multiplier))throw Error('Invalid fixed damage parameters');
 return Object.freeze({rolls:Object.freeze([]),subtotal:base,multiplier,...(critical?{preTypeMultiplier:2}:{}),amount:Math.floor(base*(critical?2:1)*multiplier)});
}
