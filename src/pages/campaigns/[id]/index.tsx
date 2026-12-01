import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { FaUsers } from 'react-icons/fa';
import CampaignAdmin from '@/components/campaign/CampaignAdmin';
import CampaignCharacter from '@/components/campaign/CampaignCharacter';
import CampaignLayout, { type CampaignPanel } from '@/components/campaign/CampaignLayout';
import CampaignDialog from '@/components/campaign/CampaignDialog';
import CampaignTeamPreview, { savedHP, type CampaignRoster } from '@/components/campaign/CampaignTeamPreview';
import Invitations from '@/components/campaign/Invitations';
import { campaignInvitationBlock } from '@/lib/campaign-invite-policy';
import NextAdventureCard from '@/components/campaign/NextAdventureCard';
import ContinueAdventureCard from '@/components/campaign/ContinueAdventureCard';
import { TrainerAvatar } from '@/components/game/GameLayout';
import { GameBadge, GameButton, GameLink, GameLoadingState } from '@/components/game/GameUI';
import { resolveCampaignRules } from '@/engine/core/campaign-rules';
import type { EncounterState } from '@/engine/core/types';
import { isSavedEncounter } from '@/lib/campaign-adventure';
import { getCampaign, listMembers, modeLabel, roles, type CampaignEntry, type Member } from '@/lib/campaign-client';
import { request } from '@/lib/game-client';
import { requireSession } from '@/lib/require-session';

export const getServerSideProps = requireSession;

function TrainerShowcase({ isPlayer, member, role, roster, rosterError, trainerHref }: {
  isPlayer: boolean; member?: Member; role: string; roster?: CampaignRoster | null; rosterError: boolean; trainerHref: string;
}) {
  const name = roster?.character.name;
  return <section className="campaign-showcase" aria-label="Trainer showcase">
    <div className="campaign-portrait"><TrainerAvatar image={member?.image} name={name || member?.name} /></div>
    <div className="campaign-showcase-copy">
      <p className="campaign-kicker">{isPlayer ? 'Your trainer' : 'Your campaign role'}</p>
      <h2>{name || (!isPlayer ? member?.name || 'Campaign guide' : roster === null ? 'Choose your trainer' : 'Trainer showcase')}</h2>
      <p>{role}</p>
      {isPlayer && (rosterError ? <p role="alert">Your trainer could not be loaded.</p>
        : roster === undefined ? <p role="status">Loading your trainer…</p>
        : name ? <GameLink href={trainerHref} variant="secondary">View Trainer</GameLink> : null)}
    </div>
  </section>;
}

function CampaignParty({ members, entry, onInvite, inviteNotice }: { members: Member[]; entry: CampaignEntry; onInvite?: () => void; inviteNotice?: string }) {
  const active = members.filter(member => member.status === 'active');
  return <section className="campaign-panel campaign-party" id="party" tabIndex={-1}>
    <h2><FaUsers aria-hidden="true" /> Your party</h2>
    {active.length ? <>
      <div className="campaign-party-portraits">{active.slice(0, 5).map(member => <span key={member.id} title={member.name || 'Party member'}><TrainerAvatar image={member.image} name={member.name} /></span>)}</div>
      <p>{active.length} {active.length === 1 ? 'party member' : 'party members'}</p>
    </> : <p>Your party is empty.</p>}
    <div className="mt-2 flex flex-wrap items-start gap-3">
    {!!active.length && <details><summary>View Party</summary><ul>{active.map(member => <li key={member.id}>
        <TrainerAvatar image={member.image} name={member.name} />
        <span><strong>{member.name || 'Party member'}{member.id === entry.membership.id ? ' (You)' : ''}</strong>
        {member.trainerName && <span>{member.trainerName}</span>}
        <small>{roles(member, entry.campaign.ownerId)}</small></span>
      </li>)}</ul></details>}
      {onInvite && <GameButton variant="secondary" aria-haspopup="dialog" onClick={onInvite}>Invite Players</GameButton>}
    </div>
    {inviteNotice && <p>{inviteNotice}</p>}
  </section>;
}

export default function CampaignOverview() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  return <CampaignDetails key={id} id={id} />;
}

function CampaignDetails({ id }: { id: string }) {
  const router = useRouter();
  const [data, setData] = useState<{ entry: CampaignEntry; members: Member[] }>();
  const [error, setError] = useState('');
  const [roster, setRoster] = useState<CampaignRoster | null>();
  const [rosterError, setRosterError] = useState(false);
  const [encounterRefreshFailed, setEncounterRefreshFailed] = useState(false);
  const [encounters, setEncounters] = useState<unknown[] | 'loading' | 'error'>('loading');
  const [deployments, setDeployments] = useState<Record<string, string>>({});
  const [retry, setRetry] = useState(0);
  const [membershipAction, setMembershipAction] = useState(false);
  const [actionError, setActionError] = useState('');
  const actionLock = useRef(false);
  const [panel, setPanel] = useState<CampaignPanel>();
  const opener = useRef<HTMLElement | null>(null);
  function openPanel(next: CampaignPanel) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setActionError('');
    setPanel(next);
  }
  function closePanel(destination?: string) {
    setPanel(undefined);
    requestAnimationFrame(() => {
      if (!destination) { opener.current?.focus(); return; }
      const section = document.getElementById(destination);
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    });
  }
  const base = `/campaigns/${encodeURIComponent(id)}`;
  const path = `/api${base}`;

  useEffect(() => {
    if (!id) return;
    let live = true;
    setError('');
    setRosterError(false);
    setEncounters('loading');
    setEncounterRefreshFailed(false);
    setDeployments({});
    Promise.all([getCampaign(id), listMembers(id)]).then(([entry, members]) => {
      if (!live) return;
      setData({ entry, members });
      if (entry.membership.isPlayer) {
        request<CampaignRoster | null>(`${path}/character`).then(value => {
          if (live) setRoster(value);
        }).catch(() => { if (live) setRosterError(true); });
      }
      if (!entry.membership.isPlayer) setRoster(undefined);
    }).catch(() => { if (live) setError('This campaign could not be opened. Check your membership and try again.'); });
    return () => { live = false; };
  }, [id, path, retry]);

  const ready = Boolean(data);
  useEffect(() => {
    if (!ready) return;
    function focusParty() {
      if (location.hash !== '#party') return;
      const party = document.getElementById('party');
      party?.focus({ preventScroll: true });
      party?.scrollIntoView({ block: 'start' });
    }
    focusParty();
    window.addEventListener('hashchange', focusParty);
    router.events?.on('hashChangeComplete', focusParty);
    return () => {
      window.removeEventListener('hashchange', focusParty);
      router.events?.off('hashChangeComplete', focusParty);
    };
  }, [ready, router.events]);

  const plays = data?.entry.membership.isPlayer;
  useEffect(() => {
    if (!id || plays === undefined) return;
    let live = true;
    let pending = false;
    async function loadEncounters() {
      if (pending) return;
      pending = true;
      try {
        const value = await request<unknown>(`${path}/encounters`);
        if (!live) return;
        if (!Array.isArray(value)) throw new Error('Battle list unavailable');
        setEncounters(value);
        setEncounterRefreshFailed(false);
        const current = value.filter(isSavedEncounter).filter(encounter => encounter.status !== 'completed');
        if (!plays || current.length !== 1) { setDeployments({}); return; }
        const details = await request<{ archivedAt?: string | null; state: Pick<EncounterState, 'combatants' | 'status'> }>(`${path}/encounters/${current[0].id}`).catch(() => null);
        if (!live) return;
        if (details?.archivedAt) {
          setEncounters(value.filter(row => !isSavedEncounter(row) || row.id !== current[0].id));
        }
        const combatants = details && !details.archivedAt && details.state.status !== 'completed' ? details.state.combatants : [];
        setDeployments(Object.fromEntries(combatants.flatMap(combatant =>
          combatant.kind === 'pokemon' && combatant.sideId === 'side-0'
            ? [[combatant.id, combatant.deployment === 'active' ? 'Active' : 'Reserve']]
            : [])));
      } catch {
        if (live) { setEncounters(current => Array.isArray(current) ? current : 'error'); setEncounterRefreshFailed(true); }
      } finally { pending = false; }
    }
    void loadEncounters();
    const timer = setInterval(() => { if (!document.hidden) void loadEncounters(); }, 4000);
    return () => { live = false; clearInterval(timer); };
  }, [id, path, plays, retry]);

  useEffect(() => {
    if (!data) return;
    const requested = router.query.panel;
    if (requested !== 'more' && requested !== 'inventory' && requested !== 'info' && requested !== 'tools') return;
    const { campaign, membership } = data.entry;
    if (requested !== 'tools' || campaign.ownerId === membership.userId || (membership.isDm && campaign.dmMode !== 'automated')) {
      setPanel(requested);
    }
    void router.replace(base, undefined, { shallow: true, scroll: false });
  }, [data, router, base]);

  const refresh = () => setRetry(value => value + 1);

  async function exitCampaign(remove: boolean) {
    if (actionLock.current || !window.confirm(remove
      ? 'Delete this campaign and its campaign records? Personal trainer records are kept.'
      : 'Leave this campaign? Your personal trainer and Pokémon will be kept.')) return;
    actionLock.current = true;
    setMembershipAction(true);
    setActionError('');
    try {
      await request(remove ? path : `${path}/leave`, 'DELETE');
      await router.push('/campaigns');
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'Unable to update the campaign.');
    } finally {
      actionLock.current = false;
      setMembershipAction(false);
    }
  }

  if (error || !data) return <div className="game-container">
    <GameLink href="/campaigns" variant="secondary">← Your Adventures</GameLink>
    {error ? <section className="campaign-panel mt-4"><p role="alert">{error}</p><GameButton onClick={refresh}>Try again</GameButton></section>
      : <GameLoadingState>Opening campaign headquarters…</GameLoadingState>}
  </div>;

  const { entry, members } = data;
  const { campaign, membership } = entry;
  const owner = campaign.ownerId === membership.userId;
  const manager = owner || (membership.isDm && campaign.dmMode !== 'automated');
  const canEnter = manager || membership.isPlayer;
  const active = campaign.status === 'active';
  const canCreate = manager || (membership.isPlayer && campaign.settings.allowPlayerEncounterCreation);
  const canInvite = campaign.playMode === 'multiplayer' && (manager || (membership.isPlayer && campaign.settings.allowPlayerInvites));
  const inviteBlock = campaignInvitationBlock(campaign);
  const role = roles(membership, campaign.ownerId);
  const status = { active: campaign.startState==='pre-game'?'Preparing':'Ongoing', paused: 'Paused', completed: 'Completed', archived: 'Archived' }[campaign.status];
  const rules = resolveCampaignRules(campaign.settings);
  const rosterStatus = rosterError ? 'error' : roster === undefined ? 'loading' : roster === null ? 'missing' :
    roster.pokemon.some(pokemon => savedHP(pokemon) > 0) ? 'ready' : 'empty';

  return <CampaignLayout base={base} isPlayer={membership.isPlayer} hasTools={manager} onOpen={openPanel}>
    <Head><title>{campaign.name} | Pokémon DND</title></Head>
    <header className="campaign-heading">
      <div><p className="campaign-kicker">Campaign headquarters</p><h1>{campaign.name}</h1>
        <p>{modeLabel(campaign.playMode)} · {modeLabel(campaign.dmMode)} · {role}</p>
        {campaign.description && <p className="campaign-description">{campaign.description}</p>}
      </div>
      <div className="adventure-actions"><GameBadge tone={active ? 'green' : 'neutral'}>{status}</GameBadge>
        {manager&&<GameButton variant="secondary" onClick={()=>openPanel('tools')}>Campaign settings</GameButton>}
      </div>
    </header>
    <ContinueAdventureCard id={id} base={base}/>
    <div className="campaign-showcase-grid">
      <TrainerShowcase isPlayer={membership.isPlayer} member={members.find(member => member.id === membership.id)} role={role} roster={roster} rosterError={rosterError} trainerHref={base + '/trainer'} />
      <div className="campaign-next-stack">
        {encounterRefreshFailed && Array.isArray(encounters) && <p role="alert">Could not refresh battles. Showing the last confirmed list.</p>}
        <NextAdventureCard base={base} campaignId={id} canManage={manager} onRefresh={refresh} onTrainer={() => openPanel('trainer')} input={{ canEnter, campaignActive: active, isPlayer: membership.isPlayer, canCreate, roster: rosterStatus, encounters }} />
        <CampaignParty members={members} entry={entry} onInvite={canInvite ? () => openPanel('invites') : undefined}
          inviteNotice={campaign.playMode === 'multiplayer' ? inviteBlock ?? (!canInvite ? 'Ask the owner or a GM for an invitation link.' : undefined) : undefined} />
      </div>
    </div>
    <CampaignTeamPreview roster={roster} error={rosterError} isPlayer={membership.isPlayer} deployments={deployments} teamHref={base + '/pokemon'} />
    {panel && <CampaignDialog title={{
      more: 'More', trainer: roster ? 'Your trainer' : 'Choose Your Trainer', inventory: 'Inventory',
      info: 'Campaign information', tools: 'GM Tools', invites: 'Invite players',
    }[panel]} className={panel === 'invites' ? 'campaign-invite-dialog' : undefined} onClose={() => closePanel()}>
      {panel === 'more' && <nav className="campaign-more-menu" aria-label="More campaign destinations">
        <GameLink variant="secondary" href={base+'/encounters'}>Battle encounters</GameLink>
        {manager && <GameLink variant="secondary" href={base+'/studio'}>GM Studio</GameLink>}
        <GameButton variant="secondary" onClick={() => setPanel('info')}>Campaign information</GameButton>
        {manager && <GameLink variant="secondary" href={base+'/gm'}>GM Tools</GameLink>}
        {canInvite && !manager && <GameButton variant="secondary" onClick={() => setPanel('invites')}>Invite players</GameButton>}
        <GameLink variant="secondary" href="/campaigns">Your Adventures</GameLink>
      </nav>}
      {panel === 'trainer' && membership.isPlayer && <CampaignCharacter id={id} policy={campaign.settings.characterImportPolicy} progressionEnabled={!!campaign.settings.progressionRevision}
        active={active} roster={roster} rosterError={rosterError} onViewTeam={() => closePanel('team')} onRosterChange={value => {
          setRoster(value);
          setRosterError(false);
          setData(previous => previous && ({ ...previous, members: previous.members.map(member =>
            member.id === membership.id ? { ...member, trainerName: value.character.name } : member) }));
        }} />}
      {panel === 'inventory' && <p>A campaign inventory is not available. Encounter items, when available, appear in battle.</p>}
      {panel === 'info' && <>
        <details className="campaign-panel campaign-tools"><summary>Campaign rules</summary>
          <dl>{([['Experience', modeLabel(campaign.experienceType)], ['Difficulty', campaign.settings.difficulty], ['Active Pokémon per trainer', campaign.settings.defaultActivePokemonLimit], ['Trainer capacity', campaign.settings.maxPlayers], ['Trainer imports', campaign.settings.characterImportPolicy.replace(/_/g, ' ')], ['Late joining', campaign.settings.allowLateJoin ? 'Allowed' : 'Disabled'], ['Player invitations', campaign.settings.allowPlayerInvites ? 'Allowed' : 'Disabled'], ['Player encounter creation', campaign.settings.allowPlayerEncounterCreation ? 'Allowed' : 'Disabled'], ['Weather', rules.weather ? 'Enabled' : 'Disabled'], ['Terrain effects', rules.terrain ? 'Enabled' : 'Disabled'], ['Disconnected players', campaign.settings.disconnectedPlayerPolicy], ['Grace period', `${campaign.settings.disconnectTimeoutSeconds} seconds`]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </details>
        {active && canEnter && <GameLink variant="secondary" href={`${base}/battle?encounter=sandbox`}>Open Battle Sandbox</GameLink>}
        {!owner && <details className="campaign-panel campaign-tools campaign-danger">
          <summary>Membership</summary>
          <GameButton variant="secondary" disabled={membershipAction} onClick={() => void exitCampaign(false)}>Leave campaign</GameButton>
          {actionError && <p role="alert">{actionError}</p>}
        </details>}
      </>}
      {panel === 'tools' && manager && <>
        <GameLink href={base+'/gm'}>GM Control Center</GameLink><p>Review, resume or end saved encounters from Battle encounters.</p>
        <GameLink href={`${base}/encounters`} variant="secondary">Manage Existing Encounters</GameLink>
        {canInvite && <Invitations id={id} blocked={inviteBlock} />}
        {owner && <>
          <CampaignAdmin key={retry} entry={entry} members={members} onRefresh={refresh} />
          <details className="campaign-panel campaign-tools campaign-danger">
            <summary>Campaign lifecycle</summary>
            {campaign.managed ? <GameLink href={base+'/studio'} variant="secondary">Open lifecycle controls in GM Studio</GameLink>
              : <GameButton variant="secondary" disabled={membershipAction} onClick={() => void exitCampaign(true)}>Delete campaign</GameButton>}
            {actionError && <p role="alert">{actionError}</p>}
          </details>
        </>}
      </>}
      {panel === 'invites' && canInvite && <Invitations id={id} blocked={inviteBlock} compact />}
    </CampaignDialog>}
  </CampaignLayout>;
}
