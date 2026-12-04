import {handbookTMIds} from './handbook-tms';
import type {EncounterState,PokemonCombatant} from './types';
import type {GameDataRegistry} from '../data/registry';
import {diceLabel,diceOwner,type RandomSource} from './random';
export const naturePowerTerrains={city:'swift',sand:'earthquake',lava:'fire-blast',cave:'shadow-ball',rocky:'rock-slide',plains:'stun-spore',forest:'razor-leaf',pond:'bubble-beam',sea:'surf',underwater:'hydro-pump'} as const;
export function naturePowerMove(choice?:string){
 if(!choice||!Object.prototype.hasOwnProperty.call(naturePowerTerrains,choice))throw Error('Choose the DM-approved Nature Power terrain');
 return naturePowerTerrains[choice as keyof typeof naturePowerTerrains];
}
export function sleepTalkMove(actor:PokemonCombatant,registry:GameDataRegistry,rng:RandomSource){
 if(!actor.volatile.some(m=>m.kind==='asleep')||actor.nonvolatile?.kind==='frozen'||actor.paralysisBlocked||actor.actionForfeited||actor.modifiers?.some(m=>m.kind==='slack-off'||m.kind==='memento'))throw Error('Sleep Talk requires an otherwise eligible sleeping Pokémon');
 const options=actor.pokemon.learnedMoves.filter(m=>m.moveId!=='sleep-talk'&&registry.getMove(m.moveId)?.timing.trim().toLowerCase()==='1 action');
 if(!options.length)return undefined;
 return options[diceOwner(actor.name,'Sleep Talk',()=>diceLabel('Random learned move',()=>rng.nextInt(1,options.length)))-1].moveId;
}
export function metronomeMove(actor:PokemonCombatant,rng:RandomSource){return handbookTMIds[diceOwner(actor.name,'Metronome',()=>diceLabel('TM d100',()=>rng.nextInt(1,100)))];}
export const delegatedMoveIds=['copycat','mirror-move','nature-power','sleep-talk','metronome','assist','me-first','instruct','mimic','sketch','struggle'];
