import type {PokemonCombatant} from './types';
export function substituteHP(p:PokemonCombatant){return p.modifiers?.find(m=>m.kind==='substitute')?.amount??0;}
export function absorbSubstitute(p:PokemonCombatant,amount:number){
 const hp=substituteHP(p);
 if(hp<=0||amount<=0)return {pokemon:p,amount,absorbed:0};
 const absorbed=Math.min(hp,amount),remaining=hp-absorbed;
 return {pokemon:{...p,modifiers:p.modifiers!.flatMap(m=>m.kind!=='substitute'?[m]:remaining>0?[{...m,amount:remaining}]:[])},amount:amount-absorbed,absorbed};
}
export function substituteBlocksStatus(p:PokemonCombatant,sourceId:string){return sourceId!==p.id&&substituteHP(p)>0;}
export function substituteOverflow(p:PokemonCombatant,amount:number){return Math.max(0,amount-substituteHP(p));}
