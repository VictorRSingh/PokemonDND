import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { characterTableAtom, selectedCharacterAtom, gameActionAtom, gameBusyAtom, gameErrorAtom } from '@/atoms/atoms';
import { GameButton, GameEmptyState, GameLink, GameLoadingState } from '@/components/game/GameUI';
import CampaignDialog from '@/components/campaign/CampaignDialog';
import PokemonGenerator from '@/components/pokemon/PokemonGenerator';
import PokemonCollection from '@/components/pokemon/PokemonSheet';
import { collectionHp, personalPokemonEdit, type SheetPokemon } from '@/lib/collection-sheet';
import { requireSession } from '@/lib/require-session';

export const getServerSideProps = requireSession;
export default function PersonalTrainerPage() {
  const router = useRouter();
  return <PersonalTrainer key={String(router.query.name ?? '')} name={router.query.name} />;
}

function PersonalTrainer({ name }: { name?: string | string[] }) {
  const table = useAtomValue(characterTableAtom);
  const setCharacter = useSetAtom(selectedCharacterAtom);
  const character = typeof name === 'string' ? table?.readByName(name) : undefined;
  useEffect(() => { setCharacter(character); }, [character, setCharacter]);
  const team = (character?.ownedPokemon ?? []).flatMap(pokemon => pokemon.id
    ? [{ id: pokemon.id, name: pokemon.name, number: pokemon.number, data: pokemon }] : []);
  return <div className="game-container collection-page">
    <Head><title>{(character?.name || 'Trainer') + ' | Pokémon DND'}</title></Head>
    <GameLink href="/app" variant="secondary">← Trainers</GameLink>
    {!character ? table ? <GameEmptyState title="Trainer unavailable"><p>Choose a trainer from your personal collection.</p></GameEmptyState>
      : <GameLoadingState>Loading your trainers…</GameLoadingState>
      : <>
        <header className="campaign-heading"><div><p className="campaign-kicker">Personal Collection</p><h1>{character.name}</h1>
          <p>Personal trainers and Pokémon can be copied into campaigns that allow imports.</p></div>
          <PokemonGenerator />
        </header>
        {team.length ? <PokemonCollection team={team} actions={pokemon => <PersonalPokemonActions key={pokemon.id} pokemon={pokemon} />} />
          : <GameEmptyState title="Your team is empty"><p>Use Create Pokémon to add your first companion.</p></GameEmptyState>}
      </>}
  </div>;
}

function PersonalPokemonActions({ pokemon }: { pokemon: SheetPokemon }) {
  const run = useSetAtom(gameActionAtom);
  const busy = useAtomValue(gameBusyAtom);
  const globalError = useAtomValue(gameErrorAtom);
  const { current, max } = collectionHp(pokemon);
  const [mode, setMode] = useState<'edit' | 'remove'>();
  const [nickname, setNickname] = useState('');
  const [hp, setHp] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  function close() {
    setMode(undefined);
    requestAnimationFrame(() => opener.current?.focus());
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const changes = personalPokemonEdit(hp, nickname, max);
    if (!changes) { setError(`Enter HP between 0 and ${max}.`); return; }
    setError('');
    if (await run({ path: `/api/pokemon/${encodeURIComponent(pokemon.id)}`, method: 'PATCH', body: changes })) {
      setFeedback('Pokémon saved.');
      close();
    } else setError('Your changes could not be saved.');
  }
  async function remove() {
    if (busy) return;
    setError('');
    if (await run({ path: `/api/pokemon/${encodeURIComponent(pokemon.id)}`, method: 'DELETE' })) close();
    else setError('This Pokémon could not be removed.');
  }
  return <div className="sheet-actions">
    <button className="game-button game-button--secondary" type="button" ref={opener} aria-haspopup="dialog" onClick={() => {
      setError(''); setFeedback(''); setHp(String(current)); setNickname(pokemon.data.given_name ?? ''); setMode('edit');
    }}>Edit Pokémon</button>
    {feedback && <p role="status">{feedback}</p>}
    {mode && <CampaignDialog title={mode === 'edit' ? 'Edit personal Pokémon' : 'Remove Pokémon?'} onClose={close}>
      {mode === 'edit' ? <form className="game-form" onSubmit={save}>
        <label>Nickname<input className="game-field" value={nickname} onChange={event => setNickname(event.target.value)} /></label>
        <label>Current HP<input className="game-field" type="number" min={0} max={max} step="any" required value={hp} onChange={event => setHp(event.target.value)} /></label>
        <div className="sheet-links">{[{ label: '−1 HP', value: -1 }, { label: '+1 HP', value: 1 }].map(({ label, value }) =>
          <GameButton key={label} variant="secondary" disabled={busy} onClick={() => setHp(String(Math.max(0, Math.min(max, (Number(hp) || 0) + value))))}>{label}</GameButton>)}
          <GameButton variant="secondary" disabled={busy} onClick={() => setHp(String(max))}>Full HP</GameButton></div>
        <div className="sheet-links"><GameButton type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</GameButton>
          <GameButton variant="secondary" onClick={close}>Cancel</GameButton></div>
        <GameButton variant="secondary" disabled={busy} onClick={() => { setError(''); setMode('remove'); }}>Remove Pokémon…</GameButton>
      </form> : <>
        <p>Remove {pokemon.data.given_name || pokemon.name} from your personal team?</p>
        <div className="sheet-links"><GameButton disabled={busy} onClick={() => void remove()}>Remove permanently</GameButton>
          <GameButton variant="secondary" onClick={close}>Cancel</GameButton></div>
      </>}
      {error && <p role="alert">{globalError || error}</p>}
    </CampaignDialog>}
  </div>;
}
