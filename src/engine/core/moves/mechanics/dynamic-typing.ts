import type {ElementalType} from '../../../data/types';
import {activeHeldItem} from '../../item-suppression';
import type {EncounterState,PokemonCombatant} from '../../types';
import type {GameDataRegistry} from '../../../data/registry';
import {effectivePokemonTypes} from '../../effective-types';

const oricorioTypes:Readonly<Record<string,ElementalType>>=Object.freeze({'oricorio-baile-style':'fire','oricorio-pom-pom-style':'electric','oricorio-pau-style':'psychic','oricorio-sensu-style':'ghost'});
export function currentAttackTypes(actor:PokemonCombatant,registry:GameDataRegistry){const species=registry.getSpecies(actor.pokemon.speciesId);if(!species)throw Error('Unknown attacker species');return effectivePokemonTypes(actor,species.types);}
export function revelationDanceType(actor:PokemonCombatant):ElementalType{return oricorioTypes[actor.pokemon.speciesId]??'normal';}
export function multiAttackType(actor:PokemonCombatant,registry:GameDataRegistry,choice?:ElementalType):ElementalType{const types=currentAttackTypes(actor,registry),type=choice??types[0];if(!type||!types.includes(type))throw Error('Choose a current type for Multi-Attack');return type;}

const plateTypes:Readonly<Record<string,ElementalType>>=Object.freeze({'flame-plate':'fire','splash-plate':'water','zap-plate':'electric','meadow-plate':'grass','icicle-plate':'ice','fist-plate':'fighting','toxic-plate':'poison','earth-plate':'ground','sky-plate':'flying','mind-plate':'psychic','insect-plate':'bug','stone-plate':'rock','spooky-plate':'ghost','draco-plate':'dragon','dread-plate':'dark','iron-plate':'steel','pixie-plate':'fairy'});
const driveTypes:Readonly<Record<string,ElementalType>>=Object.freeze({'burn-drive':'fire','chill-drive':'ice','douse-drive':'water','shock-drive':'electric'});
export function judgmentType(item?:string):ElementalType|undefined{return item&&Object.prototype.hasOwnProperty.call(plateTypes,item)?plateTypes[item]:undefined;}
export function technoBlastType(item?:string):ElementalType{return item&&Object.prototype.hasOwnProperty.call(driveTypes,item)?driveTypes[item]:'normal';}
export function dynamicAreaType(moveId:string,actor:PokemonCombatant,state?:EncounterState):ElementalType|undefined{
 const item=state?activeHeldItem(state,actor):actor.pokemon.heldItemId;
 if(moveId==='judgment'){const type=judgmentType(item);if(!type)throw Error('Judgment requires a recognized held plate');return type;}
 if(moveId==='techno-blast')return technoBlastType(item);
 return undefined;
}
