import { useEffect, useState } from 'react';
import type { ContinueAdventure } from '@/lib/adventure-view';
import { request } from '@/lib/game-client';
import { GameButton, GameLink } from '@/components/game/GameUI';

const actions: Partial<Record<ContinueAdventure['state'],string>>={
  draft:'Begin Adventure',battle:'Resume battle','battle-paused':'View paused battle',readiness:'Check readiness',
  preparation:'Open preparation',results:'View battle results',paused:'View paused adventure',closed:'View Battle Journal',
  completed:'View Battle Journal','choose-battle':'Choose a saved battle',recovery:'Review saved progress',
};

export default function ContinueAdventureCard({ id, base }: {id:string;base:string}) {
  const [next,setNext]=useState<ContinueAdventure>();
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!id)return;
    let active=true;
    setFailed(false);
    request<ContinueAdventure>('/api'+base+'/adventure/continue').then(result=>{
      if(!active)return;
      if(result.campaignId!==id||!result.state)throw Error('Adventure state unavailable');
      setNext(result);
    }).catch(()=>{if(active)setFailed(true);});
    return()=>{active=false;};
  },[id,base,retry]);
  return <section className="campaign-panel adventure-lead" aria-label="Continue Adventure">
    <div><h2>{next?.context?.title??'Adventure'}</h2>
      {next?.context?.location&&<p>Party location · {next.context.location}</p>}
      {next?.recovery&&<p role="status">{next.recovery}</p>}
      {next?.state==='choose-battle'&&<p>Choose which saved battle to open.</p>}
      {failed&&<p role="alert">Saved adventure progress could not be loaded.</p>}
    </div>
    <div className="adventure-actions">
      <GameLink href={next?.state==='completed'||next?.state==='closed'?base+'/history':next?.state==='draft'?base+'/setup':next?.context?base+'/adventure':next?.target?.href??base+'/adventure'}>{next?.state==='draft'&&!next.capabilities.manager?'View adventure':next?actions[next.state]??'Continue Adventure':'Open Adventure'}</GameLink>
      {failed&&<GameButton variant="secondary" onClick={()=>setRetry(val=>val+1)}>Refresh progress</GameButton>}
    </div>
  </section>;
}
