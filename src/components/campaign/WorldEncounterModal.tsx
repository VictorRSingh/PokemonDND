import {useEffect,useRef,useState} from 'react';
import {FaCrosshairs,FaCheck,FaTimes} from 'react-icons/fa';
import {SavedBattle,type ArenaProps} from './BattleArena';
import BattleResults from './BattleResults';
import {PokemonSprite} from '@/components/game/GameUI';
import {createGameDataRegistry,type GameDataRegistry} from '@/engine/data';
import type {BattleArchive} from '@/lib/battle-results';
import type {AdventureView} from '@/lib/adventure-view';
import {request} from '@/lib/game-client';
import {isEncounterId} from '@/lib/campaign-adventure';
import styles from '@/styles/world-preview.module.css';

function Result({view,arena,onReturn,busy}:{view:AdventureView;arena:ArenaProps;onReturn:()=>void;busy:boolean}){
 const id=view.next.encounter?.encounterId,link=view.next.encounter?.id;
 const [archive,setArchive]=useState<BattleArchive>(),[registry,setRegistry]=useState<GameDataRegistry>(),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let live=true;setError('');setArchive(undefined);
  if(!isEncounterId(id)){setError('Saved battle ID is unavailable.');return;}
  request<BattleArchive>('/api/campaigns/'+encodeURIComponent(arena.campaignId)+'/history?entry='+encodeURIComponent(id!)).then(data=>{
   if(data.adventure?.id!==link||data.adventure?.runId!==view.world?.runId||data.adventure?.visitId!==view.world?.visitId||data.state?.id!==id||data.state?.status!=='completed')throw Error('The result does not match this world encounter.');
   if(live)setArchive(data);
  }).catch(e=>{if(live)setError(e.message)});
  Promise.all(['pokemon_master_list','move_list','nature_list'].map(n=>fetch('/data/'+n+'.json').then(r=>{if(!r.ok)throw Error('Game data unavailable');return r.json()}))).then(([p,m,n])=>{if(live)setRegistry(createGameDataRegistry(p,m,n))}).catch(()=>{});
  return()=>{live=false};
 },[id,link,arena.campaignId,view.world?.runId,view.world?.visitId,attempt]);
 return <><div className={styles.modalBody}>{error?<div role="alert"><p>{error}</p><button className={styles.modalButton} onClick={()=>setAttempt(n=>n+1)}>Reload results</button></div>:archive?<div className={styles.embeddedResults}><BattleResults archive={archive} registry={registry} campaignId={arena.campaignId} encounterId={id} embedded/></div>:<p role="status">Loading saved battle results...</p>}</div><footer className={styles.modalFooter}><button className={styles.modalButton} disabled={busy||!view.next.encounter?.canSettle||!archive} onClick={onReturn}>Return to overworld</button></footer></>;
}
export default function WorldEncounterModal({view,arena,busy,error,retry,onRetry,onRefresh,onDiscard,onAction}:{view:AdventureView;arena:ArenaProps|null;busy:boolean;error:string;retry:boolean;onRetry:()=>void;onRefresh:()=>void;onDiscard:()=>void;onAction:(kind:'prepare'|'decline'|'settle')=>void}){
 const dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null);
 const e=view.next.encounter,linked=!!e?.encounterId,results=view.next.state==='results';
 useEffect(()=>{const el=dialog.current;if(!el)return;const opener=document.activeElement as HTMLElement|null;el.showModal();heading.current?.focus({preventScroll:true});return()=>{if(el.open)el.close();if(opener?.isConnected)opener.focus();};},[]);
 if(!e)return null;
 return <dialog ref={dialog} className={styles.encounterModal+' '+(linked?styles.battleModal:styles.inviteModal)} aria-labelledby="world-encounter-title" onCancel={event=>event.preventDefault()}>
  <header className={styles.modalHeader}><div><small>{results?'ENCOUNTER COMPLETE':linked?'DND BATTLE':'WILD ENCOUNTER'}</small><h2 id="world-encounter-title" ref={heading} tabIndex={-1}>{e.title}</h2></div>{linked&&<span>Saved battle</span>}</header>
  {(error||retry)&&<div className={styles.modalError} role="alert"><p>{error||'The last action was not confirmed.'}</p>{retry&&<><button disabled={busy} onClick={onRetry}>Retry same action</button><button disabled={busy} onClick={onDiscard}>Discard and refresh</button></>}</div>}
  {!linked?<><div className={styles.encounterPrompt}><FaCrosshairs/><h3>A Pokemon encounter awaits!</h3>{!!e.opponents?.length&&<div className={styles.wildOpponents}>{e.opponents.map((p,i)=><div key={i}><PokemonSprite name={p.name} number={p.number}/><strong>{p.name}</strong><small>Lv. {p.level}</small></div>)}</div>}<p>Accept to prepare your travelling party for battle, or pass by if you do not wish to fight.</p><small>{e.trigger==='wild'||e.trigger==='random'?'Capture trial: claim Poké Balls from your campaign bag before battle.':'Story encounters cannot be captured.'}</small></div><footer className={styles.modalFooter}><button className={styles.modalSecondary} disabled={busy||retry||!e.canDecline} onClick={()=>onAction('decline')}><FaTimes/> Pass by</button><button className={styles.modalButton} disabled={busy||retry||!e.canPrepare} onClick={()=>onAction('prepare')}><FaCheck/> Accept battle</button></footer></>:
    results&&arena?<Result key={e.encounterId} view={view} arena={arena} busy={busy||retry} onReturn={()=>onAction('settle')}/>:
    arena&&isEncounterId(e.encounterId)&&['preparation','readiness','battle','battle-paused'].includes(view.next.state)?<div className={styles.modalBody+' world-embedded-battle'}><SavedBattle key={e.encounterId} {...arena} entry="saved" encounterTarget={e.encounterId!} captureAllowed={e.trigger==='wild'||e.trigger==='random'} worldArea={view.world?.location} worldOrigin={{id:e.id,runId:view.world!.runId,visitId:view.world!.visitId}} embedded onViewResults={onRefresh}/></div>:
    <div className={styles.modalBody}><p role="status">This encounter needs to be refreshed or recovered.</p><button className={styles.modalButton} disabled={busy} onClick={onRefresh}>Refresh saved encounter</button>{e.canDecline&&<button className={styles.modalSecondary} disabled={busy||retry} onClick={()=>onAction('decline')}>Release preparation</button>}</div>}
  {busy&&<p className={styles.modalStatus} role="status">Synchronizing saved progress...</p>}
 </dialog>;
}
