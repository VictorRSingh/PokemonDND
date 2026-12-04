import type {EncounterState,PokemonCombatant,NonvolatileStatus,VolatileStatus} from './types';
import type {GameDataRegistry} from '../data/registry';
import type {DamageType,ElementalType} from '../data/types';
import {diceOwner,type RandomSource} from './random';
import {rollDice} from './dice';
import {activeHeldItem} from './item-suppression';
import {substituteHP} from './substitute';
import {recover,withHeldItem} from './moves/mechanics';
// Gen I–VII handbook: item names, costs and combat effect parameters.
// https://www.scribd.com/document/677468508/Pokemon-5e-Livro-de-Regras-Gen-1-7
const statusBerries={cheri:'paralyzed',chesto:'asleep',pecha:'poisoned',rawst:'burned',aspear:'frozen',persim:'confused'} as const;
const resistanceBerries:Readonly<Record<string,ElementalType>>={occa:'fire',passho:'water',wacan:'electric',rindo:'grass',yache:'ice',chople:'fighting',kebia:'poison',shuca:'ground',coba:'flying',payapa:'psychic',tanga:'bug',charti:'rock',kasib:'ghost',haban:'dragon',colbur:'dark',babiri:'steel',chilan:'normal',roseli:'fairy'};
export function berryId(item?:string){
 const id=item?.toLowerCase().replace(/[-_ ]/g,'').replace(/berry$/,'');
 return id==='cherri'?'cheri':id==='waccan'?'wacan':id;
}
export function berryPrice(item?:string):number|undefined{
 const id=berryId(item);if(!id)return;
 if(id==='leppa')return 500;if(id==='lum')return 400;if(id==='sitrus')return 800;
 if(['pomeg','kelpsy','qualot','hondew','grepa','tomato','razz'].includes(id))return 1000;
 if(id==='oran'||Object.prototype.hasOwnProperty.call(statusBerries,id)||Object.prototype.hasOwnProperty.call(resistanceBerries,id))return 200;
}
export function combatBerry(item?:string){
 const id=berryId(item);return id&&(['oran','sitrus','leppa','lum'].includes(id)||Object.prototype.hasOwnProperty.call(statusBerries,id)||Object.prototype.hasOwnProperty.call(resistanceBerries,id))?id:undefined;
}
export interface ConsumedHeldItem {readonly itemId:string;readonly turn:number;readonly round:number;readonly recycled?:boolean}
export function rememberConsumedItem(p:PokemonCombatant,id:string,s:EncounterState){return {...p,consumedHeldItem:{itemId:id,turn:s.turnNumber??1,round:s.turn?.round??1}};}
export function eatBerry(p:PokemonCombatant,item:string,s:EncounterState,rng:RandomSource,registry:GameDataRegistry,record=true,preferredMoveId?:string):PokemonCombatant{
 const id=combatBerry(item);if(!id)throw Error('Unsupported consumable berry');
 if(p.currentHP<=0)throw Error('A fainted Pokémon cannot consume a berry');
 let updated=p;
 if(id==='oran'||id==='sitrus'){
  const amount=id==='sitrus'?30:diceOwner(p.name,'Oran Berry healing',()=>rollDice({count:2,sides:4,modifier:2},rng,'digital')).total;
  updated={...p,currentHP:Math.min(p.maximumHP,p.currentHP+amount)};
 }else if(id==='lum'){
  if(p.nonvolatile)updated=recover(updated,p.nonvolatile.kind);
  for(const m of p.volatile)updated=recover(updated,m.kind);
 }else if(Object.prototype.hasOwnProperty.call(statusBerries,id)){
  const condition=statusBerries[id as keyof typeof statusBerries] as NonvolatileStatus|VolatileStatus;
  if(p.nonvolatile?.kind===condition||p.volatile.some(m=>m.kind===condition))updated=recover(p,condition);
 }
 else if(id==='leppa'){
  const available=p.pokemon.learnedMoves.filter(m=>m.pp.kind==='limited'&&registry.getMove(m.moveId)?.pp.kind==='limited');
  const chosen=available.find(m=>m.moveId===preferredMoveId)??available.find(m=>m.pp.kind==='limited'&&m.pp.remaining===0)??available.find(m=>{const max=registry.getMove(m.moveId)?.pp;return m.pp.kind==='limited'&&max?.kind==='limited'&&m.pp.remaining<max.maximum;});
  if(chosen)updated={...p,pokemon:{...p.pokemon,learnedMoves:p.pokemon.learnedMoves.map(m=>{const max=registry.getMove(m.moveId)?.pp;return m===chosen&&m.pp.kind==='limited'&&max?.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:Math.min(max.maximum,m.pp.remaining+10)}}:m;})}};
 }else{
  const type=resistanceBerries[id];
  updated={...p,modifiers:[...(p.modifiers??[]).filter(m=>m.kind!=='berry-ward'||m.moveId!==type),{kind:'berry-ward',moveId:type,expiresRound:Number.MAX_SAFE_INTEGER}]};
 }
 return record?rememberConsumedItem(updated,id,s):updated;
}
export function damageBerry(p:PokemonCombatant,amount:number,type:DamageType|undefined,s?:EncounterState){
 if(!s||!type||amount<=0||p.currentHP<=0||p.deployment!=='active')return {pokemon:p,amount};
 // Substitute takes the unreduced portion first; only damage that reaches the
 // actual Pokémon can trigger its resistance berry or consume an existing ward.
 const shield=Math.min(substituteHP(p),amount),overflow=amount-shield;
 if(overflow<=0)return {pokemon:p,amount};
 const reduced=shield+Math.floor(overflow/2);
 const ward=p.modifiers?.find(m=>m.kind==='berry-ward'&&m.moveId===type);
 if(ward)return {pokemon:{...p,modifiers:p.modifiers?.filter(m=>m!==ward)},amount:reduced};
 const item=combatBerry(activeHeldItem(s,p));
 if(item&&resistanceBerries[item]===type)return {pokemon:rememberConsumedItem(withHeldItem(p,undefined),item,s),amount:reduced};
 return {pokemon:p,amount};
}
export function triggerCombatBerry(p:PokemonCombatant,s:EncounterState,rng:RandomSource,registry:GameDataRegistry,before:EncounterState){
 const id=combatBerry(activeHeldItem(s,p));if(!id||p.currentHP<=0||p.deployment!=='active')return p;
 const prior=before.combatants.find(c=>c.kind==='pokemon'&&c.id===p.id);
 if(prior?.kind!=='pokemon')return p;
 const hasCondition=(actor:PokemonCombatant,kind:string)=>actor.nonvolatile?.kind===kind||actor.volatile.some(m=>m.kind===kind);
 const newStatus=(p.nonvolatile&&!hasCondition(prior,p.nonvolatile.kind))||p.volatile.some(m=>!hasCondition(prior,m.kind));
 const condition=statusBerries[id as keyof typeof statusBerries];
 const depleted=p.pokemon.learnedMoves.find(m=>m.pp.kind==='limited'&&m.pp.remaining===0&&prior.pokemon.learnedMoves.some(old=>old.moveId===m.moveId&&old.pp.kind==='limited'&&old.pp.remaining>0));
 const trigger=id==='oran'||id==='sitrus'?prior.currentHP*2>=prior.maximumHP&&p.currentHP*2<p.maximumHP:id==='lum'?!!newStatus:id==='leppa'?!!depleted:condition?hasCondition(p,condition)&&!hasCondition(prior,condition):false;
 return trigger?eatBerry(withHeldItem(p,undefined),id,s,rng,registry,true,depleted?.moveId):p;
}
export function recycleBerry(p:PokemonCombatant,s:EncounterState,rng:RandomSource,registry:GameDataRegistry){
 const item=p.consumedHeldItem,turn=s.turnNumber??1,round=s.turn!.round;
 if(p.pokemon.heldItemId)throw Error('Recycle requires an empty held-item slot');
 if(!item||item.recycled||item.round===round||turn-item.turn>5||turn<item.turn)throw Error('No eligible previously consumed item to Recycle');
 const restored=combatBerry(item.itemId)?eatBerry(p,item.itemId,s,rng,registry,false):withHeldItem(p,item.itemId);
 return {...restored,consumedHeldItem:{...item,recycled:true}};
}
