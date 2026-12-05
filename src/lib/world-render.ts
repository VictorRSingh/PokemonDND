import type {PartyPokemon} from './bellwater-preview';

/** Multiplayer presence controls one Pokémon per player; solo play may render its full party. */
export function worldRenderIndices(members:readonly PartyPokemon[],multiplayer:boolean,pokemonId?:string):number[]{
 if(!multiplayer)return members.map((_,index)=>index);
 const selected=members.findIndex(member=>member.id===pokemonId);
 return [selected<0?0:selected];
}
