import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { getCampaign, listMembers, roles, type CampaignEntry, type Member } from '@/lib/campaign-client';
import { collectionPath, collectionState } from '@/lib/collection-sheet';
import { request } from '@/lib/game-client';
import { GameBadge, GameButton, GameEmptyState, GameLink, GameLoadingState, PokemonSprite } from '@/components/game/GameUI';
import { TrainerAvatar } from '@/components/game/GameLayout';
import PokemonCollection from '@/components/pokemon/PokemonSheet';
import AdvancementPanel from './AdvancementPanel';
import {TravellingTeamPanel} from './CampaignProgression';
import CampaignCharacter from './CampaignCharacter';
import CampaignLayout from './CampaignLayout';
import type { CampaignRoster } from './CampaignTeamPreview';

export default function CampaignCollection({ view }: { view: 'trainer' | 'pokemon' }) {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  return <Collection key={id} id={id} view={view} />;
}

function Collection({ id, view }: { id: string; view: 'trainer' | 'pokemon' }) {
  const router = useRouter();
  const base = `/campaigns/${encodeURIComponent(id)}`;
  const [result, setResult] = useState<{ entry: CampaignEntry; roster: CampaignRoster | null; member?: Member }>();
  const [failure, setFailure] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!id) return;
    let live = true;
    getCampaign(id).then(async entry => {
      const member = listMembers(id).then(members => members.find(row => row.id === entry.membership.id)).catch(() => undefined);
      const roster = entry.membership.isPlayer ? request<CampaignRoster | null>(`/api${base}/character`) : Promise.resolve(null);
      const [saved, profile] = await Promise.all([roster, member]);
      if (live) setResult({ entry, roster: saved, member: profile });
    }).catch(() => { if (live) setFailure(true); });
    return () => { live = false; };
  }, [id, base, retry]);

  if (!result) return <div className="game-container">
    <GameLink href={base} variant="secondary">Back to Headquarters</GameLink>
    {failure ? <GameEmptyState title="Collection unavailable"><p role="alert">Check your campaign access or try again.</p>
      <GameButton onClick={() => { setFailure(false); setRetry(value => value + 1); }}>Try again</GameButton></GameEmptyState>
      : <GameLoadingState>Opening your campaign collection…</GameLoadingState>}
  </div>;

  const { entry: { campaign, membership }, roster, member } = result;
  const owner = campaign.ownerId === membership.userId;
  const manager = owner || (membership.isDm && campaign.dmMode !== 'automated');
  const isPlayer = membership.isPlayer;
  const state = collectionState(roster);
  const selectedId = typeof router.query.pokemon === 'string' ? router.query.pokemon : undefined;
  return <CampaignLayout base={base} view={view} isPlayer={isPlayer} hasTools={manager}
    onOpen={panel => { void router.push(`${base}?panel=${panel}`); }}>
    <Head><title>{(view === 'trainer' ? 'My Trainer' : 'My Pokémon') + ' | ' + campaign.name}</title></Head>
    <header className="campaign-heading">
      <div><p className="campaign-kicker">{campaign.name} · Campaign Collection</p>
        <h1>{view === 'trainer' ? 'My Trainer' : 'My Pokémon'}</h1>
        <p>{roster?.character.name || 'Independent campaign records'}</p></div>
      <GameBadge>{roles(membership, campaign.ownerId)}</GameBadge>
    </header>
    <div className="sheet-links">
      <GameLink href={base} variant="secondary">Headquarters</GameLink>
      {isPlayer && campaign.status === 'active' && <GameLink href={`${base}/encounters`} variant="secondary">Prepare for Battle</GameLink>}
    </div>
    {isPlayer&&campaign.settings.progressionRevision&&view==='pokemon'&&<TravellingTeamPanel id={id} onCollectionChanged={()=>setRetry(value=>value+1)}/>}
    {isPlayer&&campaign.settings.progressionRevision&&view==='pokemon'&&<AdvancementPanel id={id} onChanged={()=>setRetry(value=>value+1)}/> }
    {!isPlayer ? <GameEmptyState title="Trainer access required"><p>Your current campaign role does not have a trainer roster.</p></GameEmptyState>
      : view === 'pokemon' ? state === 'team' && roster
        ? <PokemonCollection team={roster.pokemon} preferredId={selectedId} onSelect={pokemonId => {
          if (selectedId !== pokemonId) void router.replace(collectionPath(id, 'pokemon', pokemonId), undefined, { shallow: true, scroll: false });
        }} />
        : <GameEmptyState title={state === 'missing-trainer' ? 'Choose your trainer' : 'Your team is empty'}>
          <p>{state === 'missing-trainer' ? 'Set up your campaign trainer on My Trainer. Personal roster import is available when campaign rules allow it.'
            : 'This campaign trainer has no Pokémon in the collection.'}</p>
          <GameLink href={collectionPath(id, 'trainer')}>My Trainer</GameLink>
        </GameEmptyState>
      : <div className="campaign-showcase-grid">
        <section className="campaign-showcase"><div className="campaign-portrait"><TrainerAvatar name={roster?.character.name || member?.name} image={member?.image} /></div>
          <div className="campaign-showcase-copy"><p className="campaign-kicker">{roles(membership, campaign.ownerId)}</p>
            <h2>{roster?.character.name || 'Your trainer awaits'}</h2>
            {roster && <GameLink href={collectionPath(id, 'pokemon')}>View Pokémon</GameLink>}</div>
        </section>
        <section className="campaign-panel sheet-trainer-profile">
          <h2>{roster ? 'Trainer profile' : 'Choose Your Trainer'}</h2>
          {roster ? <>
            <p>{roster.pokemon.length} {roster.pokemon.length === 1 ? 'companion' : 'companions'} in this campaign.</p>
            <p>Your campaign roster stays separate from your personal collection.</p>
            {!!roster.pokemon.length && <ul className="trainer-companions" aria-label="Campaign companions">
              {roster.pokemon.map(pokemon => <li key={pokemon.id}>
                <GameLink href={collectionPath(id, 'pokemon', pokemon.id)} variant="secondary">
                  <PokemonSprite number={pokemon.number} name={pokemon.name} />
                  <span>{pokemon.data.given_name?.trim() || pokemon.name}</span>
                </GameLink>
              </li>)}
            </ul>}
            {!roster.pokemon.length&&campaign.settings.progressionRevision&&<GameLink href={collectionPath(id,'pokemon')}>Check starter availability</GameLink>}
          </> : <CampaignCharacter id={id} roster={roster} rosterError={false} active={campaign.status === 'active'}
            policy={campaign.settings.characterImportPolicy} progressionEnabled={!!campaign.settings.progressionRevision}
            onViewTeam={() => { void router.push(collectionPath(id, 'pokemon')); }}
            onRosterChange={value => setResult(previous => previous && { ...previous, roster: value })} />}
        </section>
      </div>}
  </CampaignLayout>;
}
