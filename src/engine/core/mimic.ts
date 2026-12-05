import type {Combatant,PokemonCombatant} from './types';
export interface MimicSlot {readonly index:number;readonly copiedMoveId:string}
export function mimicChoice(actor:PokemonCombatant,target:PokemonCombatant,choice?:string){
 if(!choice||choice==='mimic'||!target.pokemon.learnedMoves.some(m=>m.moveId===choice))throw Error('Choose a move known by the Mimic target');
 if(actor.pokemon.learnedMoves.some(m=>m.moveId===choice))throw Error('Mimic cannot duplicate an already-known move until move slots have independent identities');
 if(actor.transformOriginal)throw Error('Mimic cannot alter a temporary Transform moveset');
 if(actor.mimicSlot)throw Error('Mimic already active');
 return choice;
}
export function restoreMimic<T extends Combatant>(p:T):T{
 if(p.kind!=='pokemon'||!p.mimicSlot)return p;
 const {mimicSlot,...rest}=p;
 const {index,copiedMoveId}=mimicSlot;
 const slot=p.pokemon.learnedMoves[index];
 if(!slot||slot.moveId!==copiedMoveId)throw Error('Invalid Mimic slot');
 return {...rest,pokemon:{...p.pokemon,learnedMoves:p.pokemon.learnedMoves.map((m,i)=>i===index?{...m,moveId:'mimic'}:m)}} as unknown as T;
}
export function cleanupMimic<T extends Combatant>(p:T):T{
 return p.kind==='pokemon'&&p.mimicSlot&&!p.modifiers?.some(m=>m.kind==='mimic')?restoreMimic(p):p;
}
