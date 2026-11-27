import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FaCheck, FaCrosshairs, FaMap, FaPlus, FaUsers, FaExclamationTriangle, FaClock } from 'react-icons/fa';
import { GameBadge, GameButton, GameLink, PokemonSprite } from '@/components/game/GameUI';
import { TrainerAvatar } from '@/components/game/GameLayout';
import { deploymentCommand, registeredOwners, startBlocker, startRequirements, type Deployment } from '@/lib/battle-preparation';
import { listMembers, type Member } from '@/lib/campaign-client';
import { request } from '@/lib/game-client';
import type { Lobby } from '@/engine/core/multiplayer';
import type { CombatAction } from '@/engine/core/persistent-combat';
import { prototypeChoices } from '@/engine/core/prototype';
import { rosterCombatant, type RosterEntry } from '@/engine/core/roster-prototype';
import type { EncounterState, PokemonCombatant } from '@/engine/core/types';
import type { GameDataRegistry } from '@/engine/data';
import CampaignDialog from './CampaignDialog';
import PreparationMap from './PreparationMap';

type Command = CombatAction | { action: 'ready'; ready: boolean };
type Resource = 'checking' | 'missing' | 'empty' | 'unavailable';
const labels = { active: 'Active', recalled: 'Reserve', none: 'None' };
const kinds: Record<EncounterState['kind'], string> = {
  wild: 'Wild encounter', trainer: 'Trainer battle', gym: 'Gym battle', boss: 'Boss battle',
  raid: 'Raid', pvp: 'Trainer duel', custom: 'Custom encounter',
};

function PokemonTile({ name, species, number, level, hp, max, types, children }: {
  name: string; species?: string; number?: number; level?: number; hp?: number; max?: number;
  types?: readonly string[]; children?: ReactNode;
}) {
  return <div className="prep-pokemon">
    {number ? <PokemonSprite number={number} name={species || name} /> : <span className="game-ball" aria-hidden="true" />}
    <div className="prep-pokemon-info">
      <strong>{name}</strong>
      <p>{species && species !== name ? `${species} · ` : ''}{level !== undefined && `Lv. ${level}`}</p>
      {!!types?.length && <div className="campaign-types">{types.map(type => <span className="campaign-type" data-type={type.toLowerCase()} key={type}>{type}</span>)}</div>}
      {hp !== undefined && max !== undefined && <><span>{hp}/{max} HP</span><progress aria-label={`${name} health`} max={Math.max(1, max)} value={Math.max(0, hp)} /></>}
    </div>
    {children}
  </div>;
}

function SavedPokemon({ pokemon, registry, children }: { pokemon: PokemonCombatant; registry: GameDataRegistry; children?: ReactNode }) {
  const species = registry.getSpecies(pokemon.pokemon.speciesId);
  return <PokemonTile name={pokemon.name} species={species?.name} number={species?.number} level={pokemon.level}
    hp={pokemon.currentHP} max={pokemon.maximumHP} types={species?.types}>{children}</PokemonTile>;
}

export default function MultiplayerLobby({ state, lobby, memberId, manager, player, roster, registry, busy, send,
  campaignName, dmMode, error, onExport }: {
  state: EncounterState; lobby: Lobby; memberId: string; manager: boolean; player: boolean; roster: RosterEntry[];
  registry: GameDataRegistry; busy: boolean; send: (command: Command) => Promise<boolean>;
  campaignName: string; dmMode?: string; error: string; onExport: () => void;
}) {
  const [dialog, setDialog] = useState<'team' | 'enemy' | 'map'>();
  const [filter, setFilter] = useState('');
  const [enemy, setEnemy] = useState('');
  const [message, setMessage] = useState('');
  const [localError, setLocalError] = useState('');
  const [members, setMembers] = useState<Member[]>();
  const [resource, setResource] = useState<Resource>('checking');
  const opener = useRef<HTMLElement | null>(null);
  const base = `/campaigns/${state.campaignId}`;

  useEffect(() => {
    if (!state.campaignId) return;
    let active = true;
    listMembers(state.campaignId).then(rows => { if (active) setMembers(rows); }).catch(() => {});
    if (player && !roster.length) {
      request<object | null>(`/api${base}/character`).then(result => {
        if (active) setResource(result ? 'empty' : 'missing');
      }).catch(() => { if (active) setResource('unavailable'); });
    }
    return () => { active = false; };
  }, [base, player, roster.length, state.campaignId]);

  const pokemon = state.combatants.filter((combatant): combatant is PokemonCombatant => combatant.kind === 'pokemon');
  const trainers = state.combatants.filter(combatant => combatant.kind === 'trainer' && combatant.sideId === 'side-0')
    .sort((left, right) => Number(lobby.owners[right.id] === memberId) - Number(lobby.owners[left.id] === memberId));
  const trainerProfiles = Object.fromEntries(state.combatants.filter(actor => actor.kind === 'trainer')
    .map(actor => [actor.id, members?.find(member => member.id === lobby.owners[actor.id])]));
  const ownTeam = pokemon.filter(combatant => lobby.owners[combatant.id] === memberId);
  const activeCount = ownTeam.filter(combatant => combatant.deployment === 'active').length;
  const reserveCount = ownTeam.length - activeCount;
  const enemies = pokemon.filter(combatant => combatant.sideId === 'side-1');
  const ownerIds = registeredOwners(lobby);
  const readyCount = ownerIds.filter(owner => lobby.ready[owner] === true).length;
  const ready = lobby.ready[memberId] === true;
  const canReady = player && activeCount > 0;
  const limit = state.rules.activePokemonLimit;
  const principal={memberId,manager,player,automated:dmMode==='automated'};
  const eligibleMembers=members&&new Set(members.filter(member=>member.status==='active'&&member.isPlayer).map(member=>member.id));
  const requirements=startRequirements(state,lobby,principal,eligibleMembers);
  const blocked=manager?startBlocker(state,lobby,principal,eligibleMembers):undefined;
  const remaining=requirements.filter(row=>row.status!=='ready').length;
  const missingRegistration = members?.filter(member => member.status === 'active' && member.isPlayer && !ownerIds.includes(member.id));
  const stale = members && ownerIds.some(owner => !members.some(member => member.id === owner && member.status === 'active' && member.isPlayer));
  const choices = prototypeChoices(registry);
  const query = filter.trim().toLowerCase();
  const matching = choices.filter(choice => {
    const species = registry.getSpecies(choice.id);
    return !query || [choice.name, String(species?.number ?? ''), ...(species?.types ?? [])].some(value => value.toLowerCase().includes(query));
  });
  const selectedEnemy = matching.find(choice => choice.id === enemy);

  function open(next: typeof dialog) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDialog(next);
    setMessage('');
    setLocalError('');
  }
  function close() {
    if (busy) return;
    setDialog(undefined);
    requestAnimationFrame(() => {
      if (opener.current?.isConnected) opener.current.focus();
      else document.getElementById('prep-team-action')?.focus();
    });
  }

  async function operate(command: Command, success: string, dismiss?: boolean) {
    if (busy) return false;
    setLocalError('');
    setMessage('');
    if (!await send(command)) return false;
    setMessage(success);
    if (dismiss) close();
    return true;
  }

  function choose(row: RosterEntry, next: Deployment) {
    const existing = pokemon.find(combatant => combatant.id === row.id);
    if (existing && lobby.owners[existing.id] !== memberId) { setLocalError('This Pokémon belongs to another trainer.'); return; }
    if (next === 'active' && existing?.deployment !== 'active' && activeCount >= limit) {
      setLocalError('Active limit reached. Move an active Pokémon to Reserve or None first.');
      return;
    }
    if (!existing && next !== 'none') {
      try { rosterCombatant(row, registry, 'side-0', 0); }
      catch (failure) { setLocalError(failure instanceof Error ? failure.message : 'This Pokémon is unavailable.'); return; }
    }
    const command = deploymentCommand(row.id, existing, next);
    if (command) void operate(command, 'Team saved. Ready up again after your changes.');
  }

  const notice = localError || error;
  const rosterHint = { checking: 'Checking your campaign trainer…', missing: 'Choose or import a campaign trainer first.',
    empty: 'Your campaign trainer has no Pokémon. Review the campaign roster and import policy.', unavailable: 'Your campaign roster could not be loaded.' }[resource];
  const trainerControls = <GameButton id="prep-team-action" aria-haspopup="dialog" variant={activeCount ? 'secondary' : 'primary'}
    onClick={() => open('team')}>{ownTeam.length ? 'Edit Team' : 'Select Pokémon'}</GameButton>;
  const feedback = <div className="prep-feedback">
    {busy ? <p role="status">Saving…</p> : notice ? <p role="alert">{notice}</p> : message ? <p role="status">{message}</p> : null}
  </div>;
  return <section className="game-layout prep-shell" aria-label="Multiplayer battle preparation">
    <header className="prep-hero"><div>
      <p className="campaign-kicker">{campaignName} · {kinds[state.kind]}</p>
      <h1>Prepare for battle</h1>
      <p>Multiplayer · {dmMode === 'automated' ? 'Automated DM' : dmMode === 'assisted' ? 'Assisted DM' : 'Human DM'} · {state.rules.initiative === 'individual' ? 'Individual initiative' : 'Shared initiative'} · {state.rules.battlefield === 'grid' ? 'Grid battlefield' : 'Shared arena'}</p>
      <div className="prep-controls"><GameBadge>Preparing</GameBadge><GameLink href={base} variant="secondary">Campaign Headquarters</GameLink></div>
      <details><summary>Encounter reference</summary><p>{state.id}</p></details>
    </div></header>
    <div className="prep-columns">
      <div className="prep-main">
        <section className="campaign-panel"><header className="prep-heading"><h2><FaUsers aria-hidden="true" /> Your party</h2><GameBadge tone={readyCount && readyCount === ownerIds.length ? 'green' : 'neutral'}>{readyCount}/{ownerIds.length} ready</GameBadge></header>
          <div className="prep-party">
            {player && !ownTeam.length && <article className="prep-trainer"><h3>Your Trainer</h3>
              <p>{roster.length ? 'Select an active companion to join the battle.' : rosterHint}</p>{trainerControls}</article>}
            {trainers.map(trainer => {
              const owner = lobby.owners[trainer.id];
              const profile = members?.find(member => member.id === owner);
              const mine = owner === memberId;
              const team = pokemon.filter(combatant => combatant.trainerId === trainer.id);
              const active = team.filter(combatant => combatant.deployment === 'active');
              const reserves = team.filter(combatant => combatant.deployment === 'recalled');
              return <article key={trainer.id} className="prep-trainer">
                <header className="prep-heading"><TrainerAvatar image={profile?.image} name={trainer.name} />
                  <div><h3>{trainer.name}</h3><p>{mine ? 'Your Trainer' : profile?.name || 'Party trainer'}</p></div>
                  <GameBadge tone={lobby.ready[owner] ? 'green' : 'amber'}>{lobby.ready[owner] ? 'Ready' : active.length ? 'Not Ready' : 'Choose an active Pokémon'}</GameBadge>
                </header>
                <h4>Active · {active.length}/{limit}</h4>
                {active.map(combatant => <SavedPokemon key={combatant.id} pokemon={combatant} registry={registry} />)}
                {active.length < limit && <p className="prep-empty">{limit - active.length} active {limit - active.length === 1 ? 'slot' : 'slots'} open</p>}
                <h4>Reserve · {reserves.length}</h4>
                {reserves.map(combatant => <SavedPokemon key={combatant.id} pokemon={combatant} registry={registry} />)}
                {!reserves.length && <p className="prep-empty">No reserves selected</p>}
                {mine && player && trainerControls}
              </article>;
            })}
          </div>
          {!ownerIds.length && <p className="prep-empty">No trainers have registered a team yet.</p>}
          {!!missingRegistration?.length && <p className="prep-muted">Team not selected: {missingRegistration.map(member => member.trainerName || member.name || 'Trainer').join(', ')}</p>}
          {stale && <p role="status">A registered trainer may no longer be eligible. The server checks membership at launch.</p>}
        </section>
        <section className="campaign-panel"><header className="prep-heading"><h2><FaCrosshairs aria-hidden="true" /> Opposing team</h2>
          <GameBadge>{enemies.length} {enemies.length === 1 ? 'opponent' : 'opponents'}</GameBadge>
          {manager && <GameButton variant="secondary" aria-haspopup="dialog" onClick={() => open('enemy')}><FaPlus aria-hidden="true" />Add enemy</GameButton>}</header>
          {!enemies.length && <p className="prep-empty">No opponents yet.</p>}
          {enemies.map(combatant => <SavedPokemon key={combatant.id} pokemon={combatant} registry={registry}>
            {manager && <GameButton variant="secondary" disabled={busy} aria-label={`Remove ${combatant.name}`}
              onClick={() => void operate({ action: 'remove-setup', actorId: combatant.id }, 'Opponent removed.')}>Remove</GameButton>}
          </SavedPokemon>)}
        </section>
      </div>
      <aside className="prep-aside">
        <section className="campaign-panel"><h2><FaMap aria-hidden="true" /> Battlefield</h2>
          <PreparationMap state={state} registry={registry} trainerProfiles={trainerProfiles} />
          {manager && state.rules.battlefield === 'grid' && <GameButton variant="secondary" aria-haspopup="dialog" onClick={() => open('map')}>Configure Battlefield</GameButton>}
        </section>
        <section className="campaign-panel"><h2>Before you begin</h2>
          <ul className="prep-requirements" aria-label="Start requirements">{requirements.map(row=>{
            const Icon=row.status==='ready'?FaCheck:row.status==='waiting'?FaClock:FaExclamationTriangle;
            const shortcut=(row.id==='team'||row.id==='readiness'&&!canReady)&&player&&row.status==='blocked'?'team':row.id==='opponent'&&manager?'enemy':row.id==='placement'&&manager&&state.rules.battlefield==='grid'?'map':undefined;
            return <li key={row.id} data-status={row.status}><Icon aria-hidden="true"/><span><strong>{row.status==='ready'?'Ready':row.status==='waiting'?'Waiting':'Action needed'}</strong> · {row.text}</span>
              {row.status!=='ready'&&shortcut&&<GameButton variant="secondary" disabled={busy} onClick={()=>open(shortcut)}>{shortcut==='team'?'Choose team':shortcut==='enemy'?'Choose opponents':'Edit map'}</GameButton>}</li>;
          })}</ul>
          <p>Team changes reset that trainer’s readiness. The GM starts the encounter.</p>
        </section>
      </aside>
    </div>
    <footer className="prep-launch"><div><strong>{remaining?remaining+' start requirement'+(remaining===1?'':'s')+' remaining':'All start requirements met'}</strong><span className="prep-ready-count"> · {readyCount} of {ownerIds.length} trainers ready</span>
      <p aria-live="polite">{manager && blocked ? blocked : player && !canReady ? 'Select an active Pokémon before readying up.'
        : ready ? readyCount < ownerIds.length ? 'Waiting for the party.' : 'Waiting for the GM to start.'
        : canReady ? 'Your team has an active Pokémon.' : 'Ready to launch.'}</p>
      {!dialog && feedback}
    </div><div className="prep-controls">
      {player && !canReady && <GameButton variant="secondary" onClick={() => open('team')}>Select Pokémon</GameButton>}
      {canReady && <GameButton variant={manager ? 'secondary' : 'primary'} disabled={busy} onClick={() => void operate({ action: 'ready', ready: !ready }, ready ? 'Readiness cancelled.' : 'You’re ready.')}><FaCheck aria-hidden="true" />{ready ? 'Cancel Ready' : 'Ready Up'}</GameButton>}
      {manager && <GameButton disabled={busy || !!blocked} onClick={() => void operate({ action: 'start' }, 'Battle started.')}>Start Encounter</GameButton>}
    </div></footer>

    {dialog && <CampaignDialog title={{ team: 'Choose your battle team', enemy: 'Choose an opponent', map: 'Battlefield configuration' }[dialog]} onClose={close} className={dialog === 'map' ? 'prep-map-dialog' : undefined}
      status={dialog === 'map' && <span className="prep-map-status" role="status">{busy ? 'Saving...' : notice ? 'Failed' : message ? 'Saved' : 'Autosave'}</span>}>
      {dialog !== 'map' && feedback}
      {dialog === 'team' && <>
        <p>{trainers.find(trainer => lobby.owners[trainer.id] === memberId)?.name ?? roster[0]?.trainerName ?? 'Campaign roster'} · Active {activeCount}/{limit} · Reserve {reserveCount}</p>
        <p>Choices save immediately. Done closes the picker. Team changes reset readiness.</p>
        {!roster.length ? <div className="prep-empty"><p>{rosterHint}</p>
          <div className="prep-controls"><GameLink href={`${base}/trainer`}>My Trainer</GameLink><GameLink href={`${base}/pokemon`} variant="secondary">My Pokémon</GameLink></div>
        </div> : <div className="prep-picker">
          {roster.map(row => {
            const existing = pokemon.find(combatant => combatant.id === row.id);
            const species = registry.getSpecies(row.name);
            const value = existing?.deployment ?? 'none';
            return <article key={row.id} data-selected={value !== 'none'}>
              <PokemonTile name={row.data.given_name || row.name} species={row.name} number={row.number}
                level={existing?.level ?? row.data.current_level ?? row.data.level} types={species?.types}
                hp={existing?.currentHP ?? row.data.current_hit_points ?? row.data.hit_points} max={existing?.maximumHP ?? row.data.hit_points} />
              <p>Deployment: {labels[value]}</p>
              <div className="prep-deployment">{(['active', 'recalled', 'none'] as const).map(next => <GameButton key={next}
                variant={value === next ? 'primary' : 'secondary'} aria-pressed={value === next} disabled={busy || value === next}
                onClick={() => choose(row, next)}>{labels[next]}</GameButton>)}</div>
            </article>;
          })}
        </div>}
        <GameButton disabled={busy} onClick={close}>Done</GameButton>
      </>}
      {dialog === 'enemy' && manager && <>
        <label>Search bestiary<input className="game-field" placeholder="Species, type or Pokédex number" value={filter} onChange={event => setFilter(event.target.value)} /></label>
        <div className="prep-picker">{matching.map(choice => {
          const species = registry.getSpecies(choice.id);
          return <button key={choice.id} type="button" className="prep-species" aria-pressed={enemy === choice.id} onClick={() => setEnemy(choice.id)}>
            <PokemonTile name={choice.name} number={species?.number} level={choice.level} types={species?.types} />
            {species && <span>Pokédex #{species.number}</span>}
          </button>;
        })}</div>
        {!matching.length && <p>No eligible species match that search.</p>}
        <GameButton disabled={!selectedEnemy || busy} onClick={() => {
          if (selectedEnemy) void operate({ action: 'register', side: 1, selection: { kind: 'species', speciesId: selectedEnemy.id } }, 'Opponent added.', true);
        }}>Add selected opponent</GameButton>
      </>}
      {dialog === 'map' && manager && <PreparationMap state={state} registry={registry} trainerProfiles={trainerProfiles} edit busy={busy} onDone={close} onExport={onExport} feedback={feedback} send={command => operate(command, 'Battlefield saved.')} />}
    </CampaignDialog>}
  </section>;
}
