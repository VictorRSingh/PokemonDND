import { useState } from 'react';
import type { EncounterState } from '@/engine/core/types';
import type { SavedEncounter } from '@/lib/campaign-adventure';
import { GameLink } from '@/components/game/GameUI';
import { request } from '@/lib/game-client';

const statusLabels = { setup: 'Preparing', active: 'In progress', paused: 'Paused', completed: 'Completed' };
const kindLabels: Record<EncounterState['kind'], string> = {
  wild: 'Wild encounter', trainer: 'Trainer battle', gym: 'Gym battle', boss: 'Boss battle',
  raid: 'Raid', pvp: 'Trainer duel', custom: 'Custom encounter',
};

export default function EncounterChoice({ encounter, campaignId, label, href }: {
  encounter: SavedEncounter;
  campaignId: string;
  label: string;
  href: string;
}) {
  const [details, setDetails] = useState<Pick<EncounterState, 'kind' | 'combatants'>>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  async function loadDetails() {
    if (loading || details) return;
    setLoading(true);
    setFailed(false);
    try {
      const { state } = await request<{ state: Pick<EncounterState, 'kind' | 'combatants'> }>(
        `/api/campaigns/${encodeURIComponent(campaignId)}/encounters/${encodeURIComponent(encounter.id)}`);
      if (!state || !Array.isArray(state.combatants)) throw new Error('Invalid saved battle');
      setDetails(state);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  const allies = details?.combatants.filter(combatant => combatant.sideId === 'side-0') ?? [];
  const trainers = allies.filter(combatant => combatant.kind === 'trainer');
  const companions = allies.filter(combatant => combatant.kind === 'pokemon');
  const enemies = details?.combatants.filter(combatant => combatant.sideId === 'side-1') ?? [];
  return <li className="campaign-encounter-choice">
    <div className="campaign-encounter-heading">
      <div><strong>{(details && kindLabels[details.kind]) || 'Saved battle'} · {statusLabels[encounter.status]}</strong>
        <br /><time dateTime={encounter.createdAt}>{new Date(encounter.createdAt).toLocaleString()}</time></div>
      <GameLink variant="secondary" href={href}>{label}</GameLink>
    </div>
    <details onToggle={event => { if (event.currentTarget.open && !failed) void loadDetails(); }}>
      <summary>Battle details</summary>
      {loading && <p role="status">Loading battle details…</p>}
      {failed && <p role="alert">Battle details are unavailable. <button type="button" className="underline" onClick={() => void loadDetails()}>Retry</button></p>}
      {details && <div className="campaign-encounter-details">
        <p><strong>Trainers:</strong> {trainers.map(trainer => trainer.name).join(', ') || 'No trainers registered'}</p>
        <p><strong>Allied Pokémon:</strong> {companions.map(companion => companion.name).join(', ') || 'None registered'}</p>
        <p><strong>Opponents:</strong> {enemies.map(enemy => enemy.name).join(', ') || 'None registered'}</p>
      </div>}
    </details>
  </li>;
}
