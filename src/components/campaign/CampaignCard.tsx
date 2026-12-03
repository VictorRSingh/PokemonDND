import { useEffect, useState } from 'react';
import { FaCheck, FaUsers } from 'react-icons/fa';
import { GameBadge, PokemonSprite } from '@/components/game/GameUI';
import { TrainerAvatar } from '@/components/game/GameLayout';
import { listMembers, roles, type CampaignEntry, type Member } from '@/lib/campaign-client';
import { request } from '@/lib/game-client';

type Preview = { pokemon: { id: string; name: string; number: number }[] };

export default function CampaignCard({ entry, selected, onSelect }: { entry: CampaignEntry; selected: boolean; onSelect: () => void }) {
  const { campaign, membership } = entry;
  const [members, setMembers] = useState<Member[]>();
  const [team, setTeam] = useState<Preview['pokemon']>([]);

  useEffect(() => {
    let active = true;
    listMembers(campaign.id).then(rows => {
      if (active) setMembers(rows.filter(member => member.status === 'active'));
    }).catch(() => {});
    if (membership.isPlayer) {
      request<Preview | null>(`/api/campaigns/${encodeURIComponent(campaign.id)}/character`).then(roster => {
        if (active) setTeam(roster?.pokemon.slice(0, 4) ?? []);
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [campaign.id, membership.isPlayer]);

  const status = campaign.status==='archived'?'Archived':campaign.settings.storyVersion&&campaign.status==='active'&&entry.adventureStatus==='completed'?'Chapter complete':entry.adventureStatus==='completed'||entry.adventureStatus==='ended'?'Completed':{ active: entry.adventureStatus==='running'?'Ongoing':'Ready', paused: 'Paused', completed: 'Completed', archived: 'Archived' }[campaign.status];
  return <button className="adventure-card" type="button" onClick={onSelect} aria-pressed={selected} aria-label={`Select ${campaign.name}`} data-mode={campaign.playMode}>
    <span className="adventure-card-art">
      <GameBadge tone={status === 'Ongoing' ? 'green' : 'neutral'}>{status}</GameBadge>
      {selected && <span className="adventure-check" aria-hidden="true"><FaCheck /></span>}
    </span>
    <span className="adventure-card-content">
      <strong className="adventure-name">{campaign.name}</strong>
      {campaign.settings.storyVersion&&<span className="adventure-role">Story Mode</span>}{campaign.description && <span className="adventure-description">{campaign.description}</span>}
      <span className="adventure-role">{roles(membership, campaign.ownerId)} · {campaign.playMode === 'solo' ? 'Solo' : 'Multiplayer'}</span>
      {team.length > 0 && <span className="adventure-team">{team.map(pokemon => <PokemonSprite key={pokemon.id} number={pokemon.number} name={pokemon.name} />)}</span>}
      {members && <span className="adventure-party">
        {members.slice(0, 4).map(member => <TrainerAvatar key={member.id} image={member.image} name={member.name} />)}
        <span><FaUsers aria-hidden="true" /> {members.length} {members.length === 1 ? 'member' : 'members'}</span>
      </span>}
    </span>
  </button>;
}
