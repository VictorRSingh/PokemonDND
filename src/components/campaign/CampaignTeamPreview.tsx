import { useRef, useState } from 'react';
import { FaCompass, FaTimes } from 'react-icons/fa';
import type { PokemonData } from '@/db/schema/game';
import { GameBadge, GameButton, GameLink, PokemonSprite } from '@/components/game/GameUI';

export type CampaignPokemonPreview = { id: string; name: string; number: number; data: PokemonData };
export type CampaignRoster = { character: { id: string; name: string }; pokemon: CampaignPokemonPreview[] };

export function savedHP(pokemon: CampaignPokemonPreview) {
  return pokemon.data.current_hit_points ?? pokemon.data.hit_points;
}

function PokemonVitals({ pokemon, deployment }: { pokemon: CampaignPokemonPreview; deployment?: string }) {
  const { data } = pokemon;
  const hp = savedHP(pokemon);
  return <>
    <span className="campaign-pokemon-meta"><strong>Lv. {data.current_level ?? data.level}</strong><span>{hp}/{data.hit_points} HP</span></span>
    <progress aria-label="Saved health" max={Math.max(1, data.hit_points)} value={Math.max(0, hp)} />
    <span className="campaign-types">
      {(data.type ?? []).map(type => <span className="campaign-type" data-type={type.toLowerCase()} key={type}>{type}</span>)}
      {deployment && <GameBadge tone={deployment === 'Active' ? 'green' : 'neutral'}>{deployment}</GameBadge>}
    </span>
  </>;
}

export default function CampaignTeamPreview({ roster, error, isPlayer, deployments, teamHref }: {
  roster?: CampaignRoster | null;
  error: boolean;
  isPlayer: boolean;
  deployments: Record<string, string>;
  teamHref: string;
}) {
  const [selected, setSelected] = useState<CampaignPokemonPreview>();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  return <section className="campaign-panel campaign-team" id="team" tabIndex={-1}>
    <header><h2><FaCompass aria-hidden="true" /> Your Pokémon</h2>{isPlayer && <GameLink href={teamHref} variant="secondary">Manage Team</GameLink>}</header>
    {!!roster?.pokemon.length && roster.pokemon.every(pokemon => savedHP(pokemon) <= 0) && <p role="status">All Pokémon on your saved team have fainted. Review your trainer options before entering battle.</p>}
    {roster?.pokemon.length ? <ul className="campaign-team-grid">
      {roster.pokemon.map(pokemon => <li key={pokemon.id}>
        <button type="button" className="campaign-pokemon" aria-haspopup="dialog" onClick={event => {
          opener.current = event.currentTarget;
          setSelected(pokemon);
          dialog.current?.showModal();
        }}>
          <PokemonSprite number={pokemon.number} name={pokemon.name} />
          <strong>{pokemon.data.given_name?.trim() || pokemon.name}</strong>
          <PokemonVitals pokemon={pokemon} deployment={deployments[pokemon.id]} />
        </button>
      </li>)}
    </ul> : <div className="campaign-team-empty">
      <p>{!isPlayer ? 'This role has no campaign team.' : error ? 'Your campaign team could not be loaded.' : roster === undefined ? 'Loading your team…' : roster ? 'Your campaign team is empty. Adding Pokémon to an existing campaign trainer is not available yet.' : 'Choose a trainer from Your next adventure to bring Pokémon into this campaign.'}</p>
    </div>}
    <dialog ref={dialog} className="campaign-pokemon-dialog" aria-labelledby="campaign-pokemon-preview-title" onClose={() => opener.current?.focus()}>
      <header><h2 id="campaign-pokemon-preview-title">Pokémon preview</h2><GameButton variant="secondary" aria-label="Close Pokémon preview" onClick={() => dialog.current?.close()} autoFocus><FaTimes aria-hidden="true" /></GameButton></header>
      {selected && <>
        <PokemonSprite number={selected.number} name={selected.name} />
        <h3>{selected.data.given_name?.trim() || selected.name}</h3>
        <p>{selected.name} · Campaign roster</p>
        <PokemonVitals pokemon={selected} deployment={deployments[selected.id]} />
        <GameLink href={teamHref + '?pokemon=' + encodeURIComponent(selected.id)}>Open Full Summary</GameLink>
        {selected.data.selected_moves?.length ? <p>Moves: {selected.data.selected_moves.join(', ')}</p> : null}
      </>}
    </dialog>
  </section>;
}
