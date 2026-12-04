import type { EncounterState, PokemonCombatant, Position } from './types';
import type { GameDataRegistry } from '../data/registry';
import { registerCombatant,startEncounter } from './encounter';
import { rosterCombatant,type RosterEntry } from './roster-prototype';
import { switchBattlePokemon } from './battle-completion';
import { trainerAction } from './trainer-prototype';
import { manualPrototype } from './manual-prototype';
import {cancelConcentration} from './concentration';
import { supportedBattleMoves,escapeStringShot,standFromProne,clearMud,escapeWeb,clearBinding } from './battle';
import { prototypeAction } from './prototype';
import { tacticalAction,tacticalRoute,type TerrainMap,type TacticalMode } from './tactical-prototype';
import { decideEnemy,executeEnemy,type Difficulty } from './combat-ai';
import { setEnvironment } from './environment';
import { withDice } from './random';
import { combatModelVersion } from './combat-model';
export type Selection={kind:'species';speciesId:string}|{kind:'roster';pokemonId:string};
export type CombatAction={action:'remove-setup';actorId:string}|{action:'deploy-setup';actorId:string;reserve:boolean}|{action:'configure';difficulty?:'campaign'|Difficulty;dice?:'digital'|'physical'|'hybrid'}|{action:'map';terrain:TerrainMap}|{action:'place';actorId:string;position:Position}|{action:'environment';weather?:string;terrain?:string;rounds:number}|{action:'register';side:0|1;selection:Selection;reserve?:boolean}|{action:'start'}|{action:'attack';actorId:string;targetId:string;targetIds?:string[];moveId:string;buffChoice?:import('./special-moves').BuffChoice;damageTypeChoice?:import('../data/types').ElementalType;defensiveTypeChoice?:import('../data/types').ElementalType;areaPoint?:Position}|{action:'end-turn';actorId:string}|{action:'dash'|'dodge'|'disengage';actorId:string}|{action:'escape-strings'|'end-concentration'|'stand'|'clear-mud'|'escape-web'|'remove-web'|'warm-up'|'remove-threads';actorId:string}|{action:'ai';actorId:string}|{action:'move';actorId:string;path:Position[];mode?:TacticalMode;reactions?:{actorId:string;moveId:string}[];decline?:boolean}|{action:'switch';actorId:string;incomingId:string}|{action:'trainer';actorId:string;targetId:string;kind:'attack'|'potion'|'help'}|{action:'ruling';actorId:string;targetId:string;moveId:string;amount:number;reason:string};
export function applyCombat(s:EncounterState,r:GameDataRegistry,c:CombatAction,roster:readonly RosterEntry[],difficulty:Difficulty,automated:boolean,faces:readonly (number|null)[]=[]){
 if(combatModelVersion(s)!==1)throw new Error('Unsupported legacy combat model');
 const manual=s.rules.rollMode==='manual';
 if(!manual&&faces.length)throw new Error('Manual rolls disabled');
 if(faces.includes(null)&&!s.hybridDice)throw new Error('Digital substitution disabled');
 if(manual&&c.action==='ai'&&!s.hybridDice)throw new Error('AI requires automatic dice');
 return withDice(faces,manual&&c.action!=='ai',()=>{
 const originalRules=s.rules;
 if(manual)s={...s,rules:{...s.rules,rollMode:'digital'}};
 const run=()=>{
 const valid=(p:Position)=>Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x%5===0&&p.y%5===0&&p.x>=-30&&p.x<=40&&p.y>=-30&&p.y<=40;
 if(c.action==='configure'){if(s.status==='completed'||s.status==='paused')throw new Error('Configuration unavailable');return {state:{...s,version:s.version+1,difficultyOverride:c.difficulty??s.difficultyOverride,hybridDice:c.dice===undefined?s.hybridDice:c.dice==='hybrid',rules:{...originalRules,rollMode:c.dice===undefined?originalRules.rollMode:c.dice==='digital'?'digital' as const:'manual' as const}},message:'Battle settings updated'};}
 if(c.action==='map'||c.action==='place'){if(s.status!=='setup')throw new Error('Setup only');const terrain=c.action==='map'?c.terrain:s.battlefieldTerrain??{};if(Object.keys(terrain).length>225||Object.entries(terrain).some(([k,v])=>{const [x,y]=k.split(',').map(Number);return k!==`${x},${y}`||!valid({x,y,elevation:0})||!['normal','wall','blocked','difficult','water','hazard'].includes(v)}))throw new Error('Invalid terrain');const combatants=s.combatants.map(x=>c.action==='place'&&x.id===c.actorId?{...x,position:c.position}:x);if(c.action==='place'&&!s.combatants.some(x=>x.id===c.actorId))throw new Error('Unknown combatant');const occupied=new Set<string>();for(const x of combatants){if(!x.position||x.kind==='pokemon'&&x.deployment==='recalled')continue;const p=x.position,k=`${p.x},${p.y}`;if(!valid(p)||p.elevation!==0||occupied.has(k)||['wall','blocked'].includes(terrain[k]))throw new Error('Invalid or occupied placement');occupied.add(k);}return {state:{...s,version:s.version+1,battlefieldTerrain:terrain,combatants},message:'Battlefield updated'};}
 if(c.action==='environment'){let next=s;if(c.weather!==undefined)next=setEnvironment(next,next.version,'weather',c.weather,c.rounds);if(c.terrain!==undefined)next=setEnvironment(next,next.version,'terrain',c.terrain,c.rounds);return {state:next,message:'Environment updated'};}
 if(c.action==='remove-setup'||c.action==='deploy-setup'){
  if(s.status!=='setup')throw new Error('Setup only');
  const target=s.combatants.find(x=>x.id===c.actorId);if(!target||target.kind!=='pokemon')throw new Error('Pokémon unavailable');
  if(c.action==='deploy-setup'){
   if(target.sideId!=='side-0'||!target.trainerId)throw new Error('Allied roster Pokémon required');
   if(!c.reserve&&s.combatants.filter(x=>x.kind==='pokemon'&&x.trainerId===target.trainerId&&x.id!==target.id&&x.deployment==='active').length>=s.rules.activePokemonLimit)throw new Error('Active Pokémon limit exceeded');
   return {state:{...s,version:s.version+1,combatants:s.combatants.map(x=>x.id===target.id?{...target,deployment:c.reserve?'recalled' as const:'active' as const}:x)},message:'Team selection updated'};
  }
  const remaining=s.combatants.filter(x=>x.id!==target.id);const combatants=remaining.filter(x=>x.id!==target.trainerId||remaining.some(p=>p.kind==='pokemon'&&p.trainerId===x.id));
  return {state:{...s,version:s.version+1,combatants},message:'Pokémon removed'};
 }
 if(c.action==='register'){
  const sideId=`side-${c.side}`, n=s.combatants.filter(x=>x.kind==='pokemon'&&x.sideId===sideId).length;
  if(n>=6)throw new Error('Side limit reached');
  const slot=Array.from({length:6},(_,i)=>i).find(i=>!s.combatants.some(x=>x.sideId===sideId&&x.kind==='pokemon'&&x.position?.y===i*5));if(slot===undefined)throw new Error('No free starting slot');const position={x:c.side*5,y:slot*5,elevation:0};
  if(c.reserve&&c.selection.kind!=='roster')throw new Error('Reserve requires roster Pokémon');
  if(c.selection.kind==='roster'){
   const pokemonId=c.selection.pokemonId;const row=roster.find(x=>x.id===pokemonId);if(!row)throw new Error('Roster Pokémon unavailable');
   if(s.combatants.some(x=>x.id===row.id))throw new Error('Duplicate Pokémon');
   const trainerId=`trainer-${row.trainerId}`;const trainer=s.combatants.find(x=>x.id===trainerId);
   if(trainer&&trainer.sideId!==sideId)throw new Error('Trainer cannot join opposing sides');
   if(!trainer)s=registerCombatant(s,{id:trainerId,kind:'trainer',sideId,name:row.trainerName,level:1,abilityScores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},armorClass:10,maximumHP:10,currentHP:10,temporaryHP:0,speed:{walking:30},potions:0,campaignCharacterId:row.trainerId,position:{x:c.side===0?-5:10,y:slot*5,elevation:0}},s.version);
   s=registerCombatant(s,{...rosterCombatant(row,r,sideId,position.x),trainerId,position,deployment:c.reserve?'recalled':'active'},s.version);
  }else{
   const generatedId=Array.from({length:6},(_,i)=>`generated-${c.side}-${i}`).find(id=>!s.combatants.some(x=>x.id===id));if(!generatedId)throw new Error("No free generated ID");
   s=registerCombatant(s,generatedPokemon(r,c.selection.speciesId,generatedId,sideId,position),s.version);
  }
  return {state:s,message:'Combatant registered'};
 }
 if(c.action==='start'&&!validStartingPlacement(s))throw new Error('Invalid starting placement');
 if(c.action==='start')return {state:startEncounter(s,s.version).state,message:'Battle started'};
 if(c.action==='switch')return {state:switchBattlePokemon(s,s.version,c.actorId,c.incomingId),message:'Pokémon switched'};
 if(s.status!=='active'||!s.turn||!s.initiative[s.turn.slotIndex].combatantIds.includes(c.actorId))throw new Error('Actor is not in current turn');
 const actor=s.combatants.find(x=>x.id===c.actorId);if(!actor||actor.currentHP<=0)throw new Error('Actor unavailable');
 const terrain=(s.battlefieldTerrain??{}) as TerrainMap;
 if(c.action==='ai'){
  if(!automated||actor.kind!=='pokemon'||actor.sideId!=='side-1')throw new Error('AI actor unavailable');
  return executeEnemy(s,r,actor.id,terrain,decideEnemy(s,r,actor.id,terrain,{minX:-30,maxX:40,minY:-30,maxY:40},s.difficultyOverride&&s.difficultyOverride!=='campaign'?s.difficultyOverride:difficulty));
 }
 if(c.action==='trainer')return trainerAction(s,c.actorId,c.targetId,c.kind);
 if(c.action==='ruling')return manualPrototype(s,c.actorId,c.targetId,c.moveId,c.amount,c.reason);
 if(c.action==='end-concentration')return cancelConcentration(s,c.actorId);
 if(c.action==='escape-strings')return escapeStringShot(s,r,c.actorId);
 if(c.action==='stand')return standFromProne(s,c.actorId);
 if(c.action==='clear-mud')return clearMud(s,c.actorId);
 if(c.action==='remove-web'||c.action==='warm-up'||c.action==='remove-threads')return clearBinding(s,c.actorId,c.action);
 if(c.action==='escape-web')return escapeWeb(s,r,c.actorId);
 if(c.action==='attack')return prototypeAction(s,r,c.moveId,c.actorId,c.targetId,true,c.buffChoice,c.areaPoint,undefined,c.targetIds,c.damageTypeChoice,c.defensiveTypeChoice);
 if(c.action==='end-turn')return prototypeAction(s,r,undefined,c.actorId);
 if(c.action==='move'){
  if(s.rules.battlefield!=='grid'||c.path.some(p=>p.x< -30||p.x>40||p.y< -30||p.y>40||p.elevation<0||p.elevation>60))throw new Error('Outside battlefield');
  return tacticalRoute(s,r,c.actorId,c.path,terrain,c.mode??'walking',c.reactions??[],c.decline??false);
 }
 return tacticalAction(s,c.actorId,c.action);
 };
 const result=run();
 return {...result,state:{...result.state,rules:c.action==='configure'?result.state.rules:originalRules}};
 });
}

export function generatedPokemon(registry:GameDataRegistry,speciesId:string,id:string,sideId:string,position:Position):PokemonCombatant {
 const species=registry.getSpecies(speciesId);if(!species)throw new Error('Unknown species');
 const learnedMoves=registry.getLearnableMoves(species.id,species.baseLevel).flatMap(m=>m.kind==='defined'&&supportedBattleMoves().includes(m.move.id)
  ?[{moveId:m.move.id,pp:m.move.pp.kind==='limited'?{kind:'limited' as const,remaining:m.move.pp.maximum}:{kind:'unlimited' as const}}]:[]);
 if(!learnedMoves.length)throw new Error('No supported moves');
 const pokemon={id,speciesId:species.id,level:species.baseLevel,xp:0,abilityScores:species.abilityScores,armorClass:species.armorClass,maximumHP:species.baseHP,currentHP:species.baseHP,learnedMoves};
 return {...pokemon,kind:'pokemon',sideId,name:species.name,speed:species.speed,temporaryHP:0,deployment:'active',volatile:[],pokemon,position};
}

export function validStartingPlacement(s:EncounterState){
 const occupied=new Set<string>();
 for(const actor of s.combatants){
  if(!actor.position||actor.kind==='pokemon'&&actor.deployment==='recalled'||actor.kind==='trainer'&&!s.rules.trainerParticipation)continue;
  const key=actor.position.x+','+actor.position.y;
  if(occupied.has(key)||['wall','blocked'].includes(s.battlefieldTerrain?.[key]??''))return false;
  occupied.add(key);
 }
 return true;
}
