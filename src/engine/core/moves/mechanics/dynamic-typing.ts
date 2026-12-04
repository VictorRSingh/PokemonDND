import type {ElementalType} from '../../../data/types';
import type {PokemonCombatant} from '../../types';
import type {GameDataRegistry} from '../../../data/registry';
import {effectivePokemonTypes} from '../../effective-types';

const oricorioTypes:Readonly<Record<string,ElementalType>>=Object.freeze({'oricorio-baile-style':'fire','oricorio-pom-pom-style':'electric','oricorio-pau-style':'psychic','oricorio-sensu-style':'ghost'});
export function currentAttackTypes(actor:PokemonCombatant,registry:GameDataRegistry){const species=registry.getSpecies(actor.pokemon.speciesId);if(!species)throw Error('Unknown attacker species');return effectivePokemonTypes(actor,species.types);}
export function revelationDanceType(actor:PokemonCombatant):ElementalType{return oricorioTypes[actor.pokemon.speciesId]??'normal';}
export function multiAttackType(actor:PokemonCombatant,registry:GameDataRegistry,choice?:ElementalType):ElementalType{const types=currentAttackTypes(actor,registry),type=choice??types[0];if(!type||!types.includes(type))throw Error('Choose a current type for Multi-Attack');return type;}
