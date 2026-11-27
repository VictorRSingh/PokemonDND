import type { PokemonData } from '@/db/schema/game';
export type SheetPokemon = { id: string; name: string; number: number; data: PokemonData };
export type PersonalPokemonEdit = { current_hit_points: number; given_name: string };
export const selectPokemon = <T extends { id: string }>(team: readonly T[], id?: string) => team.find(row => row.id === id) ?? team[0];
export const collectionState = (roster: { pokemon: readonly unknown[] } | null) => !roster ? 'missing-trainer' : roster.pokemon.length ? 'team' : 'empty-team';
export function collectionHp(pokemon: SheetPokemon) {
  const max = pokemon.data.hit_points;
  return { current: pokemon.data.current_hit_points ?? max, max };
}
export function collectionPath(campaignId: string, view: 'trainer' | 'pokemon', pokemonId?: string) {
  const base = `/campaigns/${encodeURIComponent(campaignId)}/${view}`;
  return view === 'pokemon' && pokemonId ? `${base}?pokemon=${encodeURIComponent(pokemonId)}` : base;
}
export function personalPokemonEdit(hp: string, nickname: string, max: number): PersonalPokemonEdit | null {
  const value = Number(hp);
  return hp.trim() && Number.isFinite(value) && value >= 0 && value <= max
    ? { current_hit_points: value, given_name: nickname.trim() } : null;
}
