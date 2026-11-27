import Link from 'next/link';
import type { ReactNode } from 'react';
import { FaArchive, FaBookOpen, FaCompass, FaCrosshairs, FaEllipsisH, FaHome, FaInfoCircle, FaTools, FaUser, FaUsers } from 'react-icons/fa';

export type CampaignPanel = 'more' | 'trainer' | 'inventory' | 'info' | 'tools' | 'invites';

export default function CampaignLayout({ base, view = 'headquarters', isPlayer, hasTools, onOpen, children }: {
  base: string;
  view?: 'headquarters' | 'trainer' | 'pokemon' | 'encounters';
  isPlayer: boolean;
  hasTools: boolean;
  onOpen: (panel: CampaignPanel) => void;
  children: ReactNode;
}) {
  const home = view === 'headquarters';
  const team = base + '/pokemon';
  const trainer = base + '/trainer';
  return <div className="campaign-layout" id="headquarters">
    <aside className="campaign-sidebar">
      <Link className="campaign-back" href="/campaigns">← Your Adventures</Link>
      <nav aria-label="Campaign navigation">
        <Link href={base} aria-current={home ? 'page' : undefined}><FaHome aria-hidden="true" />Headquarters</Link>
        <Link href={base + '/encounters'} aria-current={view==='encounters'?'page':undefined}><FaCrosshairs aria-hidden="true" />Battle</Link>
        {isPlayer && <Link href={team} aria-current={view === 'pokemon' ? 'page' : undefined}><FaCompass aria-hidden="true" />My Pokémon</Link>}
        {isPlayer && <Link href={trainer} aria-current={view === 'trainer' ? 'page' : undefined}><FaUser aria-hidden="true" />My Trainer</Link>}
        <Link href={home ? '#party' : base + '#party'}><FaUsers aria-hidden="true" />Party</Link>
        <button type="button" aria-haspopup="dialog" onClick={() => onOpen('inventory')}><FaArchive aria-hidden="true" />Inventory</button>
        <Link href={`${base}/history`}><FaBookOpen aria-hidden="true" />Adventure Journal</Link>
        <button type="button" aria-haspopup="dialog" onClick={() => onOpen('info')}><FaInfoCircle aria-hidden="true" />Campaign information</button>
        {hasTools && <button type="button" aria-haspopup="dialog" onClick={() => onOpen('tools')}><FaTools aria-hidden="true" />GM Tools</button>}
      </nav>
    </aside>
    <div className="campaign-body">{children}</div>
    <nav className="campaign-bottom-nav" aria-label="Mobile campaign navigation">
      <Link href={base} aria-current={home ? 'page' : undefined}><FaHome aria-hidden="true" />Home</Link>
      <Link href={base + '/encounters'} aria-current={view==='encounters'?'page':undefined}><FaCrosshairs aria-hidden="true" />Battle</Link>
      {isPlayer ? <Link href={team} aria-current={view === 'pokemon' ? 'page' : undefined}><FaCompass aria-hidden="true" />Team</Link> : <span aria-disabled="true"><FaCompass aria-hidden="true" />Team</span>}
      {isPlayer ? <Link href={trainer} aria-current={view === 'trainer' ? 'page' : undefined}><FaUser aria-hidden="true" />Trainer</Link>
        : <span aria-disabled="true" aria-label="Trainer unavailable for your role"><FaUser aria-hidden="true" />Trainer</span>}
      <button type="button" aria-haspopup="dialog" onClick={() => onOpen('more')}><FaEllipsisH aria-hidden="true" />More</button>
    </nav>
  </div>;
}
