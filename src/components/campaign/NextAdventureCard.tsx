import CreateEncounter from './CreateEncounter';
﻿import EncounterChoice from './EncounterChoice';
import { FaCompass, FaPlay } from 'react-icons/fa';
import { GameButton, GameLink, GameLoadingState } from '@/components/game/GameUI';
import { nextAdventure, savedBattleHref, type SavedEncounter } from '@/lib/campaign-adventure';

function battleLabel(encounter: SavedEncounter, canManage: boolean) {
  if (encounter.status === 'setup') return 'Join Battle';
  if (encounter.status === 'paused') return canManage ? 'Open Battle to Resume' : 'View Paused Battle';
  return 'Resume Battle';
}

export default function NextAdventureCard({ base, campaignId, canManage, onRefresh, onTrainer, input }: {
  base: string;
  campaignId: string;
  canManage: boolean;
  onRefresh: () => void;
  onTrainer: () => void;
  input: Parameters<typeof nextAdventure>[0];
}) {
  const decision = nextAdventure(input);
  const battleLink = (encounter: SavedEncounter) => savedBattleHref(campaignId, encounter.id);
  const refresh = <GameButton variant="secondary" onClick={onRefresh}>Check for battles</GameButton>;
  let content;
  switch (decision.kind) {
    case 'trainer':
      content = <><h2>Your adventure begins</h2><p>Choose or import your trainer before setting out.</p><GameButton aria-haspopup="dialog" onClick={onTrainer}>Choose Your Trainer</GameButton></>;
      break;
    case 'team':
      content = <><h2>Find your companions</h2><p>Build your campaign team before entering battle.</p><GameLink href={base + '/pokemon'}>Build Your Team</GameLink></>;
      break;
    case 'battle': {
      const { encounter } = decision;
      const title = encounter.status === 'setup' ? 'Your party is gathering' : encounter.status === 'paused' ? 'Battle paused' : 'Battle in progress';
      const description = encounter.status === 'setup' ? 'Join your party and prepare your Pokémon for battle.'
        : encounter.status === 'paused' ? (canManage ? 'Open the battle and use Resume when your party is ready.' : 'You can view the battle while a GM decides when to resume.')
        : "Return to your party’s current encounter.";
      content = <><h2>{title}</h2><p>{description}</p><GameLink href={battleLink(encounter)}><FaPlay aria-hidden="true" />{battleLabel(encounter, canManage)}</GameLink></>;
      break;
    }
    case 'choose':
      content = <><h2>Choose a battle</h2><p>Your campaign has more than one available encounter.</p>
        <ul className="campaign-battles">{decision.encounters.map(encounter => <EncounterChoice key={encounter.id} encounter={encounter} campaignId={campaignId} label={battleLabel(encounter, canManage)} href={battleLink(encounter)} />)}</ul></>;
      break;
    case 'prepare':
      content = <><h2>Prepare for battle</h2><p>Gather your party and prepare your next encounter.</p></>;
      break;
    case 'waiting':
    case 'journal':
      content = <><h2>Waiting for your next adventure</h2><p>Your GM has not prepared another battle yet.</p>{refresh}{decision.kind === 'journal' && <GameLink variant="secondary" href={`${base}/history`}>Adventure Journal</GameLink>}</>;
      break;
    case 'loading':
      content = <GameLoadingState>Checking your next adventure…</GameLoadingState>;
      break;
    case 'error':
      content = <><h2>Adventure unavailable</h2><p role="alert">Your trainer or battles could not be loaded.</p>{refresh}</>;
      break;
    case 'inactive':
      content = <><h2>This campaign is on hold</h2><p>New battles are available while the campaign is ongoing.</p><GameLink variant="secondary" href={`${base}/history`}>Adventure Journal</GameLink></>;
      break;
    default:
      content = <><h2>Battle access unavailable</h2><p>Your campaign role does not include battle access.</p></>;
  }
  return <section id="battle" className="campaign-panel next-adventure" aria-label="Your next adventure" tabIndex={-1}>
    <p className="campaign-kicker"><FaCompass aria-hidden="true" /> Your next adventure</p>{content}
    {input.canEnter&&<div className="encounter-toolbar campaign-encounter-actions"><CreateEncounter campaignId={campaignId} campaignActive={input.campaignActive} canCreate={input.canCreate}/><GameLink href={base+'/encounters'} variant="secondary">View Battles</GameLink></div>}
  </section>;
}
