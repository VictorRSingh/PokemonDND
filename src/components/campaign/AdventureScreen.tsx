import Head from 'next/head';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import CampaignLayout from './CampaignLayout';
import AdventureWorld, { WorldObjectives } from './AdventureWorld';
import AdventureStudio from './AdventureStudio';
import {ProgressionPolicyPanel} from './CampaignProgression';
import { GameBadge, GameButton, GameLink, GameLoadingState } from '@/components/game/GameUI';
import { request } from '@/lib/game-client';
import type { AdventureView } from '@/lib/adventure-view';
import {useRealtime} from '@/hooks/useRealtime';

const encounterStatusText:Partial<Record<AdventureView['next']['state'],string>>={
  discovered:'The party discovered an encounter.',preparation:'Choose your team for the saved encounter.',
  readiness:'Open preparation to check party readiness.',battle:'The party is in battle.',
  'battle-paused':'This battle is paused.',results:'Review the result and return to this scene.',
  paused:'The campaign is paused. Battle progress is saved.',recovery:'An authorized manager can review the saved preparation.',
};

import CaptureBag from './CaptureBag';
type View = 'adventure'|'studio'|'bag';
type Pending = {segment:string;body:Record<string,unknown>};
export default function AdventureScreen({screen='adventure'}:{screen?:View}){
  const router=useRouter();
  const id=typeof router.query.id==='string'?router.query.id:'';
  return <AdventureSession key={id+':'+screen} id={id} screen={screen}/>;
}

function AdventureSession({id,screen}:{id:string;screen:View}){
  const router=useRouter();
  const base='/campaigns/'+encodeURIComponent(id);
  const endpoint='/api'+base;
  const [view,setView]=useState<AdventureView>();
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  const [last,setLast]=useState<Pending>();
  const [choice,setChoice]=useState('');
  const [retry,setRetry]=useState(0);
  const lock=useRef(false);
  const generation=useRef(0);
  const refresh=useCallback(async()=>{
    if(!id)return;
    const attempt=++generation.current;
    try{
      const result=await request<AdventureView>(endpoint+'/adventure');
      if(result.next.campaignId!==id)throw Error('Unexpected adventure scope.');
      if(generation.current===attempt)setView(old=>!old||result.next.revision>=old.next.revision?result:old);
    }catch(error){if(generation.current===attempt)throw error;}
  },[endpoint,id]);
  const realtime=useRealtime({campaignId:id,enabled:view?.campaign.playMode==='multiplayer',world:false,
    onRevision:notice=>{if(['adventure','lobby','encounter','battle'].includes(notice.scope)&&!lock.current)void refresh().catch(()=>{});},
    onFallbackSync:()=>{if(!lock.current)void refresh().catch(()=>{});}});
  useEffect(()=>{
    let live=true;
    let reading=false;
    async function read(){
      if(reading||lock.current)return;
      reading=true;
      try{await refresh();}catch(error){
        if(live)setError(error instanceof Error?error.message:'Unable to load the adventure.');
      }finally{reading=false;}
    }
    void read();
    const interval=view?.campaign.playMode==='multiplayer'?undefined:setInterval(()=>{if(!document.hidden)void read();},2500);
    return()=>{live=false;generation.current++;if(interval)clearInterval(interval);};
  },[refresh,retry,view?.campaign.playMode]);

  async function send(command:Pending){
    if(lock.current)return false;
    lock.current=true;
    setPending(true);
    setError('');
    setLast(undefined);
    try{
      await request(endpoint+command.segment,'POST',command.body);
      await refresh().catch(()=>setError('Action saved. Refresh to see the latest adventure.'));
      return true;
    }
    catch(error){
      setError(error instanceof Error?error.message:'Could not confirm the action.');
      setLast(command);
      await refresh().catch(()=>{});
      return false;
    }finally{lock.current=false;setPending(false);}
  }
  function mutate(segment:string,payload:Record<string,unknown>){
    if(!view||lock.current)return Promise.resolve(false);
    return send({segment,body:{...payload,commandId:crypto.randomUUID(),expectedRevision:view.next.revision}});
  }
  if(!view)return <main className="game-container">
    {error?<section className="campaign-panel"><h1>Adventure unavailable</h1><p role="alert">{error}</p>
      <GameButton onClick={()=>{setError('');setRetry(value=>value+1);}}>Try again</GameButton></section>
      :<GameLoadingState>Opening saved adventure…</GameLoadingState>}
    <GameLink href={base} variant="secondary">Campaign headquarters</GameLink>
  </main>;

  const {world,campaign,next,definitions}=view;
  const encounter=next.encounter;
  const manager=next.capabilities.manager;
  const definition=definitions.find(item=>item.id===choice)??definitions[0];
  const active=campaign.status==='active';
  return <CampaignLayout base={base} view={screen} isPlayer={next.capabilities.player} hasTools={manager}
    onOpen={panel=>void router.push(base+'?panel='+panel)}>
    <Head><title>{screen==='studio'?'GM Studio':screen==='bag'?'Bag':'Adventure'} | {campaign.name}</title></Head>
    <header className="campaign-heading"><div><p className="campaign-kicker">{campaign.name}</p>
      <h1>{screen==='studio'?'GM Studio':screen==='bag'?'Bag':world?.title??'Adventure'}</h1></div>
      <div className="adventure-actions">{campaign.status==='paused'&&<GameBadge>Paused</GameBadge>}

        <GameLink href={base} variant="secondary">Headquarters</GameLink></div>
    </header>
    {error&&<section className="campaign-panel" role="alert"><p>{error}</p>
      {last&&last.body.expectedRevision===next.revision&&<GameButton disabled={pending} variant="secondary" onClick={()=>void send(last)}>Retry same request</GameButton>}
      <GameButton variant="secondary" onClick={()=>{setError('');setRetry(value=>value+1);}}>Refresh</GameButton>
    </section>}
    {screen==='studio'&&manager&&<ProgressionPolicyPanel id={id}/>}
    {screen==='bag'?<CaptureBag id={view.next.campaignId}/>
    :screen==='studio'?(manager?<AdventureStudio view={view} base={base} busy={pending}
      publish={payload=>mutate('/adventure/definitions',payload)} lifecycle={command=>mutate('/lifecycle',{command})}
      play={command=>mutate('/adventure/commands',{command})}/>
      :<section className="campaign-panel"><p role="alert">GM Studio requires campaign manager access.</p></section>)
    :<>
      {next.recovery&&<section className="campaign-panel"><p role="status">{next.recovery}</p>
        {manager&&<GameLink href={base+'/studio'} variant="secondary">GM Studio</GameLink>}</section>}
      {!encounter&&next.target&&next.target.kind!=='adventure'&&<section className="campaign-panel adventure-lead">
        <h2>{next.state==='results'?'Battle results':'Saved encounter'}</h2>
        <GameLink href={next.target.href}>{next.state==='results'?'View results':'Open saved encounter'}</GameLink>
      </section>}
      {encounter&&world&&<section className="campaign-panel adventure-lead" aria-label="Adventure encounter">
        <div><h2>{encounter.title}</h2><p>{encounterStatusText[next.state]}</p></div>
        <div className="adventure-actions">
          {encounter.canPrepare&&<GameButton disabled={pending} onClick={()=>void mutate('/adventure/commands',{command:{
            kind:'prepare-encounter',visitId:world.visitId,linkId:encounter.id,
          }})}>Prepare encounter</GameButton>}
          {next.target?.kind==='battle'&&<GameLink href={next.target.href}>{next.state==='battle'?'Resume Battle':
            next.state==='battle-paused'?'Open paused battle':'Open preparation'}</GameLink>}
          {next.target?.kind==='results'&&<GameLink href={next.target.href} variant="secondary">View battle results</GameLink>}
          {next.state==='paused'&&encounter.encounterId&&<GameLink href={base+'/battle?encounter='+encounter.encounterId}
            variant="secondary">View saved battle</GameLink>}
          {encounter.canSettle&&encounter.version!==undefined&&<GameButton disabled={pending}
            onClick={()=>void mutate('/adventure/commands',{command:{kind:'settle-encounter',visitId:world.visitId,
              linkId:encounter.id,encounterVersion:encounter.version}})}>Return to scene</GameButton>}
          {encounter.canDecline&&<GameButton disabled={pending} variant="secondary"
            onClick={()=>void mutate('/adventure/commands',{command:{kind:'decline-encounter',visitId:world.visitId,linkId:encounter.id}})}>
            {next.state==='recovery'?'Release archived preparation':'Pass by encounter'}</GameButton>}
        </div>
      </section>}
      {world&&world.status!=='running'&&<section className="campaign-panel adventure-summary">
        <h2>{world.status==='completed'?'Adventure complete':'Adventure ended'}</h2>
        <p>{world.conclusion??(world.status==='completed'?'The party completed this adventure.':'The party brought this adventure to a close.')}</p>
        <WorldObjectives objectives={world.objectives} summary/>
        <GameLink href={base+'/history'} variant={manager&&active?'secondary':'primary'}>Read the adventure journal</GameLink>
      </section>}
      {(!world||world.status!=='running')&&active&&!['recovery','battle','battle-paused'].includes(next.state)&&<section className="campaign-panel adventure-lead">
        <div><h2>{world?'Choose the next adventure':'Begin Adventure'}</h2>
          {manager&&definition?<label>Adventure <select value={definition.id} onChange={event=>setChoice(event.target.value)}>
            {definitions.map(item=><option key={item.id} value={item.id}>{item.chapter?item.chapter+' · ':''}{item.title}</option>)}
          </select></label>:<p>{manager?'Publish an adventure in GM Studio to begin exploring.':world?'Wait for the campaign manager to start the next adventure.':'Waiting for the campaign manager to begin.'}</p>}
        </div>
        {manager&&(definition?<GameButton disabled={pending} onClick={()=>void mutate('/lifecycle',{command:{kind:'begin',definitionId:definition.id}})}>Begin Adventure</GameButton>
          :<GameLink href={base+'/studio'}>GM Studio</GameLink>)}
      </section>}
      {next.target?.kind!=='battle'&&next.battles&&next.battles.length>0&&<section className="campaign-panel">
        <h2>{next.state==='choose-battle'?'Choose a saved battle':'Saved battle'}</h2>
        <div className="adventure-actions">{next.battles.map(battle=><GameLink key={battle.id} href={battle.href} variant="secondary">
          {battle.status==='setup'?'Preparation':battle.status==='paused'?'Paused battle':'Active battle'} · {battle.id.slice(-6)}
        </GameLink>)}<GameLink href={base+'/encounters'} variant="secondary">View all battles</GameLink></div>
      </section>}
      {world?.status==='running'&&<AdventureWorld key={world.visitId} view={view} base={base} busy={pending} play={command=>mutate('/adventure/commands',{command})}/>}
      {world?.status!=='completed'&&world?.status!=='ended'&&view.journal.length>0&&<details className="campaign-panel adventure-journal-preview"><summary>Recent adventure events</summary><ol>
        {view.journal.slice(0,6).map(event=><li key={event.revision}>{event.message}</li>)}
      </ol><GameLink href={base+'/history'} variant="secondary">Open Journal</GameLink></details>}
    </>}
  </CampaignLayout>;
}
