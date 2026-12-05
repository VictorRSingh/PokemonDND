import type {EncounterState,PokemonCombatant} from './types';
export interface BattleMoneyEffects {
 readonly happyHourSides:readonly string[];
 readonly payDayHits:readonly {sourceId:string;targetId:string;amount:number}[];
}
const effects=(s:EncounterState):BattleMoneyEffects=>s.battleMoneyEffects??{happyHourSides:[],payDayHits:[]};
export function activateHappyHour(s:EncounterState,actor:PokemonCombatant):EncounterState {
 const e=effects(s);
 return e.happyHourSides.includes(actor.sideId)?s:{...s,battleMoneyEffects:{...e,happyHourSides:[...e.happyHourSides,actor.sideId]}};
}
export function scatterPayDay(s:EncounterState,actor:PokemonCombatant,target:PokemonCombatant):EncounterState {
 const e=effects(s);
 return e.payDayHits.some(h=>h.targetId===target.id)?s:{...s,battleMoneyEffects:{...e,payDayHits:[...e.payDayHits,{sourceId:actor.id,targetId:target.id,amount:10*actor.level}]}};
}
/** Victory-side prize only. Scattered cash is collected separately, not doubled. */
export function battlePrizeMoney(s:EncounterState,sideId:string,base:number):number {
 if(s.status!=='completed'||s.result?.kind!=='victory'||s.result.winner!==sideId)return 0;
 const e=effects(s);
 return base*(e.happyHourSides.includes(sideId)?2:1)+e.payDayHits.filter(h=>s.combatants.some(c=>c.id===h.sourceId&&c.sideId===sideId)).reduce((sum,h)=>sum+h.amount,0);
}
