import { battlefieldDistance,battleMoveRange } from './battle';
import { tacticalRoutes,routeCandidates,tacticalRoute,tacticalAction,tacticalReactionMoves,type TerrainMap } from './tactical-prototype';
import { tacticalCover,coverBonus } from './targeting';
import { statusRestrictions } from './status-rules';
import { typeMultiplier } from './resolution';
import { prototypeAction } from './prototype';
import type { EncounterState,Position,PokemonCombatant } from './types';
import type { GameDataRegistry } from '../data/registry';
export type Difficulty='easy'|'normal'|'hard';
type Bounds={minX:number;maxX:number;minY:number;maxY:number};
export type Decision={kind:'move';path:Position[];reason:string}|{kind:'attack';moveId:string;targetId:string;reason:string}|{kind:'dodge'|'end';reason:string};
export function decideEnemy(s:EncounterState,r:GameDataRegistry,id:string,terrain:TerrainMap,bounds:Bounds,difficulty:Difficulty):Decision {
 const a=s.combatants.find(c=>c.id===id);const end:Decision={kind:'end',reason:'No remaining usable action'};
 if(s.status!=='active'||!s.turn||a?.kind!=='pokemon'||a.currentHP<=0||!s.initiative[s.turn.slotIndex].combatantIds.includes(id)||!s.turn.resources.actionAvailable||a.actionForfeited||statusRestrictions(a).incapacitated)return end;
 const targets=s.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId!==a.sideId);
 const moves=[...a.pokemon.learnedMoves.filter(m=>!s.rules.trackPP||m.pp.kind!=='limited'||m.pp.remaining>0).map(m=>m.moveId),'struggle'];
 const options=(pos:Position|undefined)=>targets.flatMap(t=>moves.flatMap(moveId=>{const range=battleMoveRange(r,a,moveId);if(range===undefined)return [];const d=pos&&t.position?battlefieldDistance(pos,t.position):0;const cover=pos&&t.position?tacticalCover(s,pos,t.position):'none';if(s.rules.battlefield==='grid'&&(!pos||!t.position||d>range||cover==='full'))return [];const def=r.getMove(moveId);const species=r.getSpecies(t.pokemon.speciesId);const status=['growl','leer','tail-whip'].includes(moveId);const mult=def?.typing.kind==='fixed'&&species?typeMultiplier(def.typing.type,species):1;const base=moveId==='struggle'?2:status?((t.modifiers??[]).some(m=>m.kind===moveId)?0.2:2.5):moveId==='wing-attack'?5.5:moveId==='cut'?4.5:3.5;const score=difficulty==='easy'?(status?1:moveId==='struggle'?0:3):base*mult-(status?0:coverBonus(cover)*0.3)+(difficulty==='hard'&&!status?Math.max(0,1-t.currentHP/t.maximumHP)*2:0);return [{moveId,targetId:t.id,score}];})).sort((x,y)=>y.score-x.score||x.moveId.localeCompare(y.moveId)||x.targetId.localeCompare(y.targetId));
 const now=options(a.position)[0];
 if(s.rules.battlefield==='grid'&&a.position&&targets.length){let best:{path:Position[];score:number}|undefined;for(const route of tacticalRoutes(s,id,terrain,bounds).values()){if(routeCandidates(s,r,id,route.path).length)continue;const pos=route.path[route.path.length-1];const attack=options(pos)[0];const nearest=Math.min(...targets.map(t=>t.position?battlefieldDistance(pos,t.position):Infinity));const before=Math.min(...targets.map(t=>t.position?battlefieldDistance(a.position!,t.position):Infinity));const score=attack?attack.score-route.cost*0.025:!now&&nearest<before?-10-nearest-route.cost*0.025:-Infinity;if(Number.isFinite(score)&&(!best||score>best.score))best={path:route.path,score};}if(best&&(!now||best.score>now.score+0.1))return {kind:'move',path:best.path,reason:'Reposition toward a legal attack without provoking reactions'};}
 if(now)return {kind:'attack',moveId:now.moveId,targetId:now.targetId,reason:`${a.name??id} chose ${now.moveId} against ${targets.find(t=>t.id===now.targetId)?.name??now.targetId}: highest available tactical score ${now.score.toFixed(2)} (${difficulty})`};
 return targets.length?{kind:'dodge',reason:'No legal attack; defend'}:end;
}
export function executeEnemy(s:EncounterState,r:GameDataRegistry,id:string,terrain:TerrainMap,d:Decision){const result=d.kind==='move'?tacticalRoute(s,r,id,d.path,terrain,'walking'):d.kind==='attack'?prototypeAction(s,r,d.moveId,id,d.targetId):d.kind==='dodge'?tacticalAction(s,id,'dodge'):prototypeAction(s,r,undefined,id);return {...result,message:`AI: ${d.reason} | ${result.message}`};}

// Only automated enemy Pokémon may resolve reactions without a human decision.
export function planReactions(s:EncounterState,r:GameDataRegistry,moverId:string,candidates:readonly string[],dmMode:string|undefined,enabled:boolean,difficulty:Difficulty){
 const automatic:{actorId:string;moveId:string}[]=[];const manual:string[]=[];
 const mover=s.combatants.find(c=>c.id===moverId);
 for(const id of candidates){const c=s.combatants.find(x=>x.id===id);if(!enabled||dmMode!=='automated'||s.rules.rollMode==='manual'||c?.kind!=='pokemon'||c.sideId!=='side-1'||mover?.kind!=='pokemon'){manual.push(id);continue;}
 const moves=tacticalReactionMoves(s,r,id);const species=r.getSpecies(mover.pokemon.speciesId);const score=(m:string)=>{const def=r.getMove(m);return (m==='struggle'?0:3)*(difficulty!=='easy'&&def?.typing.kind==='fixed'&&species?typeMultiplier(def.typing.type,species):1);};
 const move=[...moves].sort((a,b)=>score(b)-score(a)||a.localeCompare(b))[0];if(move)automatic.push({actorId:id,moveId:move});
 }return {automatic,manual};
}
