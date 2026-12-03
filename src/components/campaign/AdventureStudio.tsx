import { useState } from 'react';
import { encounterTemplateInput } from '@/engine/core/adventure-encounter';
import { bellwater } from '@/engine/core/adventure';
import type { AdventureView } from '@/lib/adventure-view';
import AdventureTrainerProfiles from './AdventureTrainerProfiles';
import type { AdventureCommand, DefinitionInput, LifecycleInput } from '@/lib/adventure-input';
import { GameButton, GameLink } from '@/components/game/GameUI';

type Definition = Omit<Extract<DefinitionInput,{definition:unknown}>,'expectedRevision'|'commandId'>;
export default function AdventureStudio({view,base,busy,publish,lifecycle,play}:{
  view:AdventureView;base:string;busy:boolean;
  publish:(input:Definition|{template:'bellwater'|'bellwater-tower'|'bellwater-world';mode:'structured'|'open-ended'})=>Promise<boolean>;
  lifecycle:(command:LifecycleInput['command'])=>Promise<boolean>;
  play:(command:AdventureCommand['command'])=>Promise<boolean>;
}){
  const [source,setSource]=useState('');
  const [error,setError]=useState('');
  const [reason,setReason]=useState('');
  const [mode,setMode]=useState<'structured'|'open-ended'>('structured');
  const active=view.campaign.status==='active';
  const world=view.world;
  const canEnd=active&&world?.status==='running'&&['scene','exploration'].includes(view.next.state);
  return <div className="adventure-studio">
    <section className="campaign-panel">
      <h2>Campaign controls</h2>
      <div className="adventure-actions">
        <GameLink href={base+'/gm'} variant="secondary">Battle management</GameLink>
        {view.next.capabilities.owner&&<GameLink href={base+'?panel=tools'} variant="secondary">Campaign settings</GameLink>}
        {view.campaign.status==='paused'&&<GameButton disabled={busy} onClick={()=>void lifecycle({kind:'resume'})}>Resume campaign</GameButton>}
        {active&&['started','legacy-started'].includes(view.campaign.startState)&&<GameButton disabled={busy} variant="secondary"
          onClick={()=>void lifecycle({kind:'pause'})}>Pause campaign</GameButton>}
        {view.next.capabilities.owner&&active&&view.world?.status!=='running'&&['started','legacy-started'].includes(view.campaign.startState)&&
          <GameButton variant="secondary" disabled={busy} onClick={()=>{if(confirm('Complete this campaign?'))void lifecycle({kind:'complete'});}}>Complete campaign</GameButton>}
        {view.next.capabilities.owner&&view.campaign.status==='completed'&&<GameButton variant="secondary" disabled={busy}
          onClick={()=>{if(confirm('Archive this campaign?'))void lifecycle({kind:'archive'});}}>Archive campaign</GameButton>}
      </div>
      {view.next.capabilities.owner&&(view.campaign.startState==='review'||view.campaign.startState==='legacy-started')&&<form className="adventure-form"
        onSubmit={event=>{event.preventDefault();}}>
        <label>Legacy start evidence<textarea rows={2} value={reason} maxLength={500} onChange={event=>setReason(event.target.value)}/></label>
        <div className="adventure-actions">
          <GameButton variant="secondary" disabled={busy||!reason.trim()} onClick={()=>void lifecycle({kind:'reconcile-legacy-start',disposition:'prior-play',reason})}>Confirm prior play</GameButton>
          {view.campaign.startState==='review'&&<GameButton variant="secondary" disabled={busy||!reason.trim()}
            onClick={()=>void lifecycle({kind:'reconcile-legacy-start',disposition:'pre-game',reason})}>Resolve as pre-game</GameButton>}
        </div>
      </form>}
    </section>
    {active&&view.trainerProfiles&&<AdventureTrainerProfiles trainers={view.trainerProfiles} busy={busy} save={lifecycle}/>}
    {canEnd&&view.campaign.dmMode!=='automated'&&<details className="campaign-panel"><summary>Create an adventure encounter</summary>
      <GmEncounterForm visitId={world.visitId} busy={busy} play={play}/>
    </details>}
    {canEnd&&<details className="campaign-panel"><summary>Current adventure administration</summary>
      {world.mode==='open-ended'&&<GameButton variant="secondary" disabled={busy}
        onClick={()=>void play({kind:'finish',visitId:world.visitId})}>Complete open-ended adventure</GameButton>}
      <form className="adventure-form" onSubmit={async event=>{
        event.preventDefault();
        const explanation=new FormData(event.currentTarget).get('explanation');
        if(typeof explanation==='string'&&explanation.trim())await play({kind:'end',visitId:world.visitId,reason:explanation});
      }}><label>Reason for ending the adventure<textarea name="explanation" required rows={2} maxLength={500}/></label>
        <GameButton variant="secondary" type="submit" disabled={busy}>End adventure</GameButton>
      </form>
    </details>}
    <section className="campaign-panel">
      <h2>Publish an adventure</h2>
      <div className="adventure-actions"><label>Adventure structure <select value={mode} onChange={event=>setMode(event.target.value==='open-ended'?'open-ended':'structured')}>
        <option value="structured">Structured</option><option value="open-ended">Open-ended</option>
      </select></label>
        <GameButton disabled={!active||busy} onClick={()=>void publish({template:'bellwater',mode})}>Publish The Lamps of Bellwater</GameButton>
        <GameButton disabled={!active||busy} onClick={()=>void publish({template:'bellwater-tower',mode})}>Publish The Bellwater Tower Encounter</GameButton>
        <GameButton disabled={!active||busy} onClick={()=>void publish({template:'bellwater-world',mode})}>Publish Bellwater: Marsh Expedition (2D)</GameButton>
      </div>
      <details><summary>Import a custom region and adventure</summary>
        <form className="adventure-form" onSubmit={async event=>{
          event.preventDefault();setError('');
          let definition;
          try{definition=JSON.parse(source);}catch{setError('Enter valid JSON.');return;}
          if(await publish({definition}))setSource('');
        }}>
          <GameButton variant="secondary" onClick={()=>setSource(JSON.stringify({...bellwater,mode},null,2))}>Load editable example</GameButton>
          <label>Region and adventure JSON<textarea rows={16} maxLength={250000} value={source} onChange={event=>setSource(event.target.value)}/></label>
          {view.definitions.some(item=>item.chapter_id)&&<details><summary>Existing chapter IDs</summary><ul>{Array.from(new Map(view.definitions
              .filter(item=>item.chapter_id).map(item=>[item.chapter_id,item.chapter]))).map(([id,title])=><li key={id}>{title} · <code>{id}</code></li>)}</ul></details>}
          {error&&<p role="alert">{error}</p>}
          <GameButton type="submit" disabled={!active||busy||!source.trim()}>Validate and publish</GameButton>
        </form>
      </details>
    </section>
  </div>;
}

function GmEncounterForm({visitId,busy,play}:{visitId:string;busy:boolean;play:(command:AdventureCommand['command'])=>Promise<boolean>}){
  const [issue,setIssue]=useState('');
  return <form className="adventure-form" onSubmit={async event=>{
    event.preventDefault();
    const input=new FormData(event.currentTarget);
    const parsed=encounterTemplateInput.safeParse({title:input.get('title'),
      pool:String(input.get('pool')).split(',').map(item=>item.trim().toLowerCase()).filter(Boolean),
      count:Number(input.get('count')),map:input.get('map'),difficulty:input.get('difficulty')});
    if(!parsed.success){setIssue(parsed.error.issues[0]?.message??'Check the encounter settings.');return;}
    setIssue('');
    await play({kind:'gm-encounter',visitId,template:parsed.data});
  }}>
    <label>Encounter name<input name="title" required maxLength={100}/></label>
    <label>Species IDs, separated by commas<input name="pool" required maxLength={800} placeholder="bulbasaur, squirtle"/></label>
    <div className="adventure-roll-controls">
      <label>Opponents<input name="count" type="number" min={1} max={3} defaultValue={1} required/></label>
      <label>Battlefield<select name="map"><option value="clearing">Clearing</option><option value="trail">Trail</option></select></label>
      <label>Difficulty<select name="difficulty"><option value="campaign">Campaign default</option>
        <option value="easy">Easy</option><option value="normal">Normal</option><option value="hard">Hard</option>
      </select></label>
    </div>
    {issue&&<p role="alert">{issue}</p>}
    <GameButton type="submit" disabled={busy}>Discover encounter here</GameButton>
  </form>;
}
