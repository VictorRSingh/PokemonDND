import Head from 'next/head';
import { useEffect, useState } from 'react';
import { FaUsers as FaUsersIcon, FaChevronRight, FaCompass, FaDoorOpen, FaPlay, FaPlus, FaCrosshairs, FaPaw, FaMap } from 'react-icons/fa';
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

  return <div className="game-container adventure-menu rpg-home">
    <Head><title>Your Adventures | Pokémon DND</title></Head>
    <header className="rpg-hero">
      <div className="rpg-hero-copy"><small>THE WORLD IS YOUR ADVENTURE</small><h1>Pokemon <em>DND</em></h1><p>Choose your party. Explore the world. Make your story.</p></div>
    </header>
    <section className="rpg-mode-menu" aria-label="Choose game mode">
      <GameLink href="/campaigns/story" className="rpg-solo-mode"><FaCompass/><span><strong>Solo Campaign</strong><small>Start with a Pokemon and follow the story</small></span><FaChevronRight/></GameLink>
      <GameLink href="/campaigns/create?mode=adventure&play=multiplayer" className="rpg-coop-mode"><FaUsersIcon/><span><strong>Multiplayer Campaign</strong><small>Shared custom adventures; story co-op planned</small></span><FaChevronRight/></GameLink>
      <GameLink href="/campaigns/create?mode=encounter&play=solo" className="rpg-solo-encounter"><FaCrosshairs/><span><strong>Solo Encounters</strong><small>Standalone battles against AI</small></span><FaChevronRight/></GameLink>
      <GameLink href="/campaigns/create?mode=encounter&play=multiplayer" className="rpg-multi-encounter"><FaUsersIcon/><span><strong>Multiplayer Encounters</strong><small>Co-op, PvP and DM-controlled battles</small></span><FaChevronRight/></GameLink>
    </section>
<section className="rpg-menu" aria-label="Main menu">
      {selected&&<GameLink href={'/campaigns/'+selected.campaign.id+(selected.campaign.settings.storyVersion&&selected.campaign.status==='active'?(selected.adventureStatus==='running'?'/world':'/story'):selected.adventureStatus==='completed'||selected.adventureStatus==='ended'||['completed','archived'].includes(selected.campaign.status)?'/history':selected.adventureStatus==='running'?'/adventure':'/setup')} className="rpg-menu-play"><FaPlay/><span><strong>{selected.campaign.settings.storyVersion&&selected.campaign.status==='active'?'Continue Story':selected.adventureStatus==='completed'||selected.adventureStatus==='ended'||['completed','archived'].includes(selected.campaign.status)?'View Battle Journal':selected.adventureStatus==='running'?'Continue Adventure':'Open Adventure'}</strong><small>{selected.campaign.name}</small></span><FaChevronRight/></GameLink>}

      <GameLink href="/campaigns/create?mode=adventure&play=solo" variant="secondary" className="rpg-menu-item"><FaMap/><span><strong>Custom Adventure</strong><small>Create a separate sandbox campaign</small></span><FaChevronRight/></GameLink>
      <GameLink href='/app' variant="secondary" className="rpg-menu-item"><FaPaw/><span><strong>My Pokemon</strong><small>View your personal collection</small></span><FaChevronRight/></GameLink>
      <GameLink href={selected&&(selected.membership.userId===selected.campaign.ownerId||selected.membership.isDm&&selected.campaign.dmMode!=='automated')?'/campaigns/'+selected.campaign.id+'/studio':'/campaigns/create?mode=adventure'} variant="secondary" className="rpg-menu-item"><FaMap/><span><strong>DM Studio</strong><small>{selected&&(selected.membership.userId===selected.campaign.ownerId||selected.membership.isDm&&selected.campaign.dmMode!=='automated')?'Manage quests and worlds':'Create your own adventure'}</small></span><FaChevronRight/></GameLink>
      <GameLink href="/campaigns/join" variant="secondary" className="rpg-menu-item"><FaDoorOpen/><span><strong>Join Adventure</strong><small>Use an invitation</small></span><FaChevronRight/></GameLink>
    </section>
    <div className="rpg-section-head"><h2>Your Adventures</h2><span>{entries?.length??0} saved</span></div>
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

        </div>
      </>}
    <footer className="adventure-actions">


      {(!entries || error) && <GameLink href="/campaigns/create" variant="secondary"><FaCompass aria-hidden="true" /> Create Adventure</GameLink>}

    </footer>
  </div>;
}
