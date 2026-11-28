import Head from 'next/head';
import { useEffect, useState } from 'react';
import { FaChevronRight, FaCompass, FaDoorOpen, FaPlay, FaPlus } from 'react-icons/fa';
import { requireSession } from '@/lib/require-session';
import { listCampaigns, type CampaignEntry } from '@/lib/campaign-client';
import CampaignCard from '@/components/campaign/CampaignCard';
import { GameButton, GameEmptyState, GameLink, GameLoadingState } from '@/components/game/GameUI';

export const getServerSideProps = requireSession;

export default function CampaignsPage() {
  const [entries, setEntries] = useState<CampaignEntry[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('all');
  const [selectedId, setSelectedId] = useState<string>();

  useEffect(() => {
    let active = true;
    listCampaigns().then(data => { if (active) setEntries(data); }).catch(failure => {
      if (active) setError(failure instanceof Error ? failure.message : 'Unable to load adventures.');
    });
    return () => { active = false; };
  }, [retry]);

  const visible = (entries ?? []).filter(({ campaign }) =>
    (mode === 'all' || campaign.playMode === mode) &&
    `${campaign.name} ${campaign.description}`.toLowerCase().includes(search.trim().toLowerCase()));
  const selected = visible.find(({ campaign }) => campaign.id === selectedId) ?? visible[0];

  function clearFilters() {
    setSearch('');
    setMode('all');
  }

  return <div className="game-container adventure-menu">
    <Head><title>Your Adventures | Pokémon DND</title></Head>
    <header className="adventure-title">
      <h1><span className="game-ball" aria-hidden="true" /> Your Adventures</h1>
      <p>Continue your Pokémon tabletop campaigns.</p>
    </header>
    {error ? <GameEmptyState title="Adventures unavailable"><p role="alert">{error}</p><GameButton onClick={() => { setError(''); setRetry(value => value + 1); }}>Try again</GameButton></GameEmptyState>
      : !entries ? <GameLoadingState>Loading adventures…</GameLoadingState>
      : <>
        {entries.length > 0 && <details className="adventure-filters">
          <summary>Find an adventure</summary>
          <div><input className="game-field" aria-label="Search adventures" placeholder="Search adventures" value={search} onChange={event => setSearch(event.target.value)} />
          <select className="game-field" aria-label="Play mode" value={mode} onChange={event => setMode(event.target.value)}><option value="all">All modes</option><option value="solo">Solo</option><option value="multiplayer">Multiplayer</option></select></div>
        </details>}
        {!entries.length && <GameEmptyState title="Your journey starts here"><p>Create an adventure of your own or join a friend's party.</p></GameEmptyState>}
        {entries.length > 0 && !visible.length && <GameEmptyState title="No matching adventures"><GameButton variant="secondary" onClick={clearFilters}>Clear filters</GameButton></GameEmptyState>}
        <div className="adventure-grid">
          {visible.map(entry => <CampaignCard key={entry.campaign.id} entry={entry} selected={selected?.campaign.id === entry.campaign.id} onSelect={() => setSelectedId(entry.campaign.id)} />)}
          <GameLink href="/campaigns/create" variant="secondary" className="adventure-create">
            <FaPlus aria-hidden="true" /><strong>Create Adventure</strong>
          </GameLink>
        </div>
      </>}
    <footer className="adventure-actions">
      {selected && <GameLink href={`/campaigns/${selected.campaign.id}/adventure`} className="adventure-continue"><FaPlay aria-hidden="true" /> Continue Adventure <FaChevronRight aria-hidden="true" /></GameLink>}
      {(!entries || error) && <GameLink href="/campaigns/create" variant="secondary"><FaCompass aria-hidden="true" /> Create Adventure</GameLink>}
      <GameLink href="/campaigns/join" variant="secondary"><FaDoorOpen aria-hidden="true" /> Join Adventure</GameLink>
    </footer>
  </div>;
}
