import Head from 'next/head';
import { useSession } from 'next-auth/react';
import { useRef, useState, type FormEvent } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { FaPlus } from 'react-icons/fa';
import { characterTableAtom, gameActionAtom, gameBusyAtom, gameErrorAtom } from '@/atoms/atoms';
import { GameButton, GameEmptyState, GameLink, GameLoadingState, PokemonSprite } from '@/components/game/GameUI';
import { TrainerAvatar } from '@/components/game/GameLayout';
import CampaignDialog from '@/components/campaign/CampaignDialog';
import { requireSession } from '@/lib/require-session';

export const getServerSideProps = requireSession;
export default function TrainersPage() {
  const table = useAtomValue(characterTableAtom);
  const run = useSetAtom(gameActionAtom);
  const busy = useAtomValue(gameBusyAtom);
  const gameError = useAtomValue(gameErrorAtom);
  const { data: session } = useSession();
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [dialog, setDialog] = useState<{ kind: 'create' } | { kind: 'remove'; name: string; id: string }>();
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const opener = useRef<HTMLElement | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const cards = table?.records.filter(trainer => trainer.name.toLowerCase().includes(search.trim().toLowerCase()));
  function close() {
    setDialog(undefined);
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : createButton.current)?.focus());
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!table || !dialog || busy) return;
    setError('');
    const trimmed = name.trim();
    if (dialog.kind === 'create' && (!trimmed || trimmed.length > 15 || /[/?#]/.test(trimmed) || table.exists(trimmed))) {
      setError('Use a unique trainer name of 1–15 characters without /, ? or #.');
      return;
    }
    const action = dialog.kind === 'create'
      ? { path: '/api/characters', method: 'POST' as const, body: { name: trimmed } }
      : { path: `/api/characters/${encodeURIComponent(dialog.id)}`, method: 'DELETE' as const };
    if (!await run(action)) { setError('Trainer could not be saved.'); return; }
    setFeedback(dialog.kind === 'create' ? 'Trainer created.' : 'Trainer deleted.');
    close();
  }
  return <div className="game-container collection-page">
    <Head><title>Your Trainers | Pokémon DND</title></Head>
    <header className="campaign-heading"><div><p className="campaign-kicker">Personal Collection</p><h1>Your Trainers</h1>
      <p>Build your personal teams and bring a copy into campaigns that allow imports.</p></div>
      <button className="game-button game-button--primary" ref={createButton} disabled={!table || busy} type="button" onClick={event => {
        opener.current = event.currentTarget; setName(''); setError(''); setDialog({ kind: 'create' });
      }}><FaPlus aria-hidden="true" />Create Trainer</button>
    </header>
    {feedback && <p role="status">{feedback}</p>}
    {!!table?.records.length && <label className="trainer-search">Find a trainer<input className="game-field" value={search} onChange={event => setSearch(event.target.value)} /></label>}
    {!table ? <GameLoadingState>Loading trainers…</GameLoadingState>
      : !cards?.length ? <GameEmptyState title={table.records.length ? 'No matching trainers' : 'Your journey starts here'}>
        <p>{table.records.length ? 'Try a different name.' : 'Create a trainer to start building your personal collection.'}</p>
      </GameEmptyState>
      : <section className="adventure-grid" aria-label="Personal trainers">{cards.map(trainer => <article className="campaign-panel trainer-menu-card" key={trainer.id}>
        <div><TrainerAvatar name={trainer.name} image={session?.user?.image} /><h2>{trainer.name}</h2></div>
        <p>{trainer.ownedPokemon.length} Pokémon</p>
        {!!trainer.ownedPokemon.length && <div className="adventure-team">{trainer.ownedPokemon.slice(0, 4).map(pokemon => <PokemonSprite key={pokemon.id} number={pokemon.number} name={pokemon.name} />)}</div>}
        <div className="sheet-links"><GameLink href={`/dm/${encodeURIComponent(trainer.name)}`} variant="secondary">View Trainer</GameLink>
          {trainer.id && <GameButton variant="secondary" aria-label={`Delete ${trainer.name}`} disabled={busy} onClick={event => {
            opener.current = event.currentTarget; setError(''); setDialog({ kind: 'remove', name: trainer.name, id: trainer.id! });
          }}>Delete…</GameButton>}</div>
      </article>)}</section>}
    {dialog && <CampaignDialog title={dialog.kind === 'create' ? 'Create Trainer' : 'Delete trainer?'} onClose={close}>
      <form className="game-form" onSubmit={submit}>
        {dialog.kind === 'create' ? <label>Trainer name<input className="game-field" required maxLength={15} value={name} onChange={event => setName(event.target.value)} /></label>
          : <p>Delete {dialog.name} and their personal Pokémon? Campaign copies are independent.</p>}
        {error && <p role="alert">{gameError || error}</p>}
        <div className="sheet-links"><GameButton type="submit" disabled={busy}>{dialog.kind === 'create' ? 'Create Trainer' : 'Delete permanently'}</GameButton>
          <GameButton variant="secondary" onClick={close}>Cancel</GameButton></div>
      </form>
    </CampaignDialog>}
  </div>;
}
