import { useState } from 'react';
import { GameBadge, GameButton, GameLink } from '@/components/game/GameUI';
import type { AdventureView } from '@/lib/adventure-view';
import type { AdventureCommand } from '@/lib/adventure-input';
import RegionMap from './RegionMap';
import AdventureSkillCheck, { signed, SkillOutcome } from './AdventureSkillCheck';

type World = NonNullable<AdventureView['world']>;

export function WorldObjectives({objectives,summary=false}:{objectives:World['objectives'];summary?:boolean}){
  if(!objectives.length)return null;
  return <section className="adventure-objectives" aria-label="Objectives"><h3>Objectives</h3>
    <ul className="adventure-list">{objectives.map(goal=><li key={goal.key}><strong>{goal.title}</strong>
      <GameBadge tone={goal.status==='completed'?'green':'neutral'}>{goal.status==='completed'?'Complete':
        goal.status==='failed'?'Failed':summary?'Unfinished':goal.required?'Required':'Optional'}</GameBadge>
    </li>)}</ul>
  </section>;
}

export default function AdventureWorld({view,base,busy,play}:{
  view:AdventureView; base:string; busy:boolean; play:(command:AdventureCommand['command'])=>Promise<boolean>;
}){
  const [text,setText]=useState('');
  const world=view.world;
  if(!world)return null;
  const manager=view.next.capabilities.manager;
  const live=view.campaign.status==='active'&&world.status==='running'&&['scene','exploration'].includes(view.next.state);
  const canAct=live&&view.next.capabilities.player&&view.trainer;
  const manual=view.campaign.dmMode!=='automated';
  const ownActions=world.requests.filter(item=>item.own&&(item.status==='pending'||item.status==='accepted'));
  return <div className="adventure-world">
    <section className="campaign-panel adventure-scene">
      <header><h2>{world.scene}</h2></header>
      <p className="adventure-narrative">{world.narrative}</p>
      {world.lastEncounter&&<p role="status" className="adventure-skill-result">{world.lastEncounter.message}</p>}
      {live&&world.encounterChoices&&world.encounterChoices.length>0&&<div className="adventure-actions">
        {world.encounterChoices.map(choice=><div key={choice.key}>
          {(choice.dialogue?.length??0)>0&&<blockquote className="adventure-dialogue" aria-label="Scene dialogue">
            {choice.dialogue?.map((line,index)=><p key={index}><strong>{line.speaker}:</strong> {line.text}</p>)}
          </blockquote>}
          <GameButton disabled={busy} onClick={()=>void play({kind:'discover-encounter',visitId:world.visitId,choiceId:choice.key})}>{choice.label}</GameButton>
        </div>)}
      </div>}
      {live&&view.next.capabilities.player&&!view.trainer&&<GameLink variant="secondary" href={base+'/trainer'}>Set up your trainer</GameLink>}
      {canAct&&world.actions.length>0&&<div className="adventure-scene-actions" aria-label="Scene actions">
        {world.actions.map(action=>{
          const request=ownActions.find(item=>item.kind===action.kind&&item.choiceId===action.key);
          const choose=()=>void play({kind:'choose',visitId:world.visitId,choiceId:action.key});
          const dialogue=(action.dialogue?.length??0)>0&&<blockquote className="adventure-dialogue" aria-label="Scene dialogue">
            {action.dialogue?.map((line,index)=><p key={index}><strong>{line.speaker}:</strong> {line.text}</p>)}
          </blockquote>;
          if(action.kind==='skill')return <div key={action.key}>{dialogue}<AdventureSkillCheck action={action} request={request}
            manual={manual} busy={busy} choose={choose}/></div>;
          if(action.attempt)return <div key={action.key} className="adventure-choice-status" role="status">
            <div><strong>{action.label}</strong>
              <GameBadge tone={action.attempt==='accepted'?'green':'neutral'}>{action.attempt==='accepted'?'Completed':'Awaiting GM'}</GameBadge>
            </div>
            {request?.outcome?.message&&<p>{request.outcome.message}</p>}
          </div>;
          return <div key={action.key}>{dialogue}<GameButton disabled={busy} onClick={choose}>{action.label}</GameButton></div>;
        })}
      </div>}
      {canAct&&manual&&<details className="adventure-local-action"><summary>Request a local action</summary>
        <form className="adventure-form" onSubmit={async event=>{
          event.preventDefault();
          if(text.trim()&&await play({kind:'request',visitId:world.visitId,text}))setText('');
        }}>
          <label>What does your trainer do?<textarea maxLength={1000} rows={2} value={text} onChange={event=>setText(event.target.value)}/></label>
          <GameButton type="submit" variant="secondary" disabled={busy||!text.trim()}>Send to GM</GameButton>
        </form>
      </details>}
      <SceneRequests world={world} manager={manager} live={live} busy={busy} play={play}/>
    </section>
    <aside className="campaign-panel adventure-surroundings">
      <RegionMap title={world.region} map={world.map} canTravel={live&&(manager||canAct)} manager={manager} busy={busy}
        travel={connectionId=>void play({kind:'travel',visitId:world.visitId,connectionId})}/>
      <WorldObjectives objectives={world.objectives}/>
    </aside>
  </div>;
}

function SceneRequests({world,manager,live,busy,play}:{
  world:World;manager:boolean;live:boolean;busy:boolean;play:(command:AdventureCommand['command'])=>Promise<boolean>;
}){
  const [decision,setDecision]=useState<{requestId:string;accept:boolean}>();
  const [reason,setReason]=useState('');
  const [modifier,setModifier]=useState('');
  const [dice,setDice]=useState('digital');
  const [face,setFace]=useState('');
  const visible=world.requests.filter(item=>{
    if(item.own&&item.status==='accepted'&&(item.kind==='skill'||item.kind==='choice'))return false;
    return item.kind!=='skill'||item.status==='pending'||(!item.own&&manager)||item.status==='rejected';
  });
  const request=visible.find(item=>item.id===decision?.requestId&&item.status==='pending');
  const skill=request?.kind==='skill'&&decision?.accept;
  if(!visible.length)return null;
  return <section className="adventure-requests">
    <h3>Scene requests</h3>
    <ul className="adventure-list">{visible.map(item=><li key={item.id}>
      <div><strong>{item.trainer} · {item.label}</strong><p>{item.status==='pending'?'Awaiting GM':item.status}</p>
        {item.outcome?.reason&&<p>{item.outcome.reason}</p>}
        {item.kind==='skill'&&<SkillOutcome outcome={item.outcome}/>}
      </div>
      <div className="adventure-actions">
        {live&&item.own&&item.status==='pending'&&<GameButton variant="secondary" disabled={busy}
          onClick={()=>void play({kind:'withdraw',visitId:world.visitId,requestId:item.id})}>Withdraw request</GameButton>}
        {live&&manager&&item.status==='pending'&&[true,false].map(accept=><GameButton key={String(accept)} variant="secondary"
          disabled={busy} onClick={()=>{setReason('');setModifier('');setFace('');setDice('digital');setDecision({requestId:item.id,accept});}}>
          {accept?'Resolve':'Decline'}
        </GameButton>)}
      </div>
    </li>)}</ul>
    {live&&request&&decision&&<form className="adventure-form adventure-ruling" onSubmit={async event=>{
      event.preventDefault();
      if(await play({kind:'adjudicate',visitId:world.visitId,requestId:request.id,accept:decision.accept,reason,
        ...(skill&&modifier!==''?{modifier:Number(modifier)}:{}),...(skill&&dice==='physical'?{face:Number(face)}:{})}))setDecision(undefined);
    }}>
      {skill&&<div className="adventure-roll-controls">
        <label>Dice <select value={dice} onChange={event=>setDice(event.target.value)}>
          <option value="digital">Roll digital d20</option><option value="physical">Record physical d20</option>
        </select></label>
        {dice==='physical'&&<label>d20 face<input type="number" required min={1} max={20} value={face} onChange={event=>setFace(event.target.value)}/></label>}
        <label>Total modifier override<input type="number" min={-20} max={20} value={modifier} onChange={event=>setModifier(event.target.value)}
          placeholder={request.check?signed(request.check.modifier):'Trainer modifier'}/></label>
      </div>}
      <label>Ruling for {request.trainer}<textarea required maxLength={1000} rows={2} value={reason} onChange={event=>setReason(event.target.value)}/></label>
      <div className="adventure-actions"><GameButton type="submit" disabled={busy||!reason.trim()||!!skill&&dice==='physical'&&!face}>Save ruling</GameButton>
        <GameButton variant="secondary" onClick={()=>setDecision(undefined)}>Cancel</GameButton></div>
    </form>}
  </section>;
}
