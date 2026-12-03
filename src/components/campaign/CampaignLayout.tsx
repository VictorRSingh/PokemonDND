import Link from 'next/link';
import type { ReactNode } from 'react';
import { FaArchive, FaBookOpen, FaCompass, FaCrosshairs, FaEllipsisH, FaInfoCircle, FaTools, FaUser, FaUsers } from 'react-icons/fa';

export type CampaignPanel = 'more' | 'trainer' | 'inventory' | 'info' | 'tools' | 'invites';
type View = 'headquarters'|'adventure'|'trainer'|'pokemon'|'encounters'|'gm'|'studio'|'bag'|'history'|'encounter-history';

export default function CampaignLayout({ base, view = 'headquarters', isPlayer, hasTools, onOpen, children }: {
  base: string; view?: View; isPlayer:boolean; hasTools:boolean;
  onOpen:(panel:CampaignPanel)=>void; children:ReactNode;
}) {
  const links = [
    {name:'Adventure',url:base+'/adventure',active:view==='headquarters'||view==='adventure',icon:FaCompass},
    {name:'Party',url:base+'#party',active:view==='trainer',icon:FaUsers},
    {name:'Pokémon',url:base+'/pokemon',active:view==='pokemon',icon:FaUser,disabled:!isPlayer},
    {name:'Bag',url:base+'/bag',active:view==='bag',icon:FaArchive},
    {name:'Journal',url:base+'/history',active:view==='history',icon:FaBookOpen},
  ];
  const primary=()=>links.map(({name,url,active,icon:Icon,disabled})=>disabled
    ? <span key={name} aria-disabled="true"><Icon aria-hidden="true"/>{name}</span>
    : <Link key={name} href={url} aria-current={active?'page':undefined}><Icon aria-hidden="true"/>{name}</Link>);
  return <div className="campaign-layout" id="headquarters">
    <aside className="campaign-sidebar">
      <Link className="campaign-back" href="/campaigns">← Your Adventures</Link>
      <nav aria-label="Campaign navigation">
        {primary()}
        <Link href={base+'/history?view=encounters'} aria-current={view==='encounter-history'?'page':undefined}><FaCrosshairs aria-hidden="true"/>Battle encounters</Link>
        {view==='encounters'&&<Link href={base+'/encounters'} aria-current="page"><FaCrosshairs aria-hidden="true"/>Manage encounters</Link>}
        {hasTools&&<Link href={base+'/studio'} aria-current={view==='studio'||view==='gm'?'page':undefined}><FaTools aria-hidden="true"/>GM Studio</Link>}
        <button type="button" aria-haspopup="dialog" onClick={()=>onOpen('info')}><FaInfoCircle aria-hidden="true"/>Campaign information</button>
      </nav>
    </aside>
    <div className="campaign-body">{children}</div>
    <nav className="campaign-bottom-nav" aria-label="Mobile campaign navigation">
      {primary()}
      <button type="button" aria-haspopup="dialog" onClick={()=>onOpen('more')}><FaEllipsisH aria-hidden="true"/>More</button>
    </nav>
  </div>;
}
