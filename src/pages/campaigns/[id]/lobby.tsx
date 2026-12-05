import {useCallback,useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/router';
import {FaCheck,FaCompass,FaUsers,FaLock} from 'react-icons/fa';
import {requireSession} from '@/lib/require-session';
import {getCampaign,type CampaignEntry} from '@/lib/campaign-client';
import {request} from '@/lib/game-client';
import type {AdventureView} from '@/lib/adventure-view';
import type {AdventureLobby} from '@/lib/adventure-lobby';
import type {LobbyInput} from '@/lib/adventure-lobby-input';
import {adventureEntry} from '@/lib/rpg-entry';
import {GameButton,GameLink,GameLoadingState,PokemonSprite} from '@/components/game/GameUI';
import Invitations from '@/components/campaign/Invitations';
import MultiplayerRoom from '@/components/campaign/MultiplayerRoom';
import {campaignInvitationBlock} from '@/lib/campaign-invite-policy';
import {useRealtime} from '@/hooks/useRealtime';
export const getServerSideProps=requireSession;
export default function LobbyPage(){const router=useRouter();const id=typeof router.query.id==='string'?router.query.id:'';return <Lobby key={id} id={id}/>;}
function Lobby({id}:{id:string}){
 const router=useRouter(),base='/campaigns/'+encodeURIComponent(id),api='/api'+base;
 const [data,setData]=useState<{entry:CampaignEntry;view:AdventureView;lobby:AdventureLobby}>(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[selection,setSelection]=useState<{ids:string[];leader:string}|null>(null),[definition,setDefinition]=useState('');
 const sawOpen=useRef(false),entering=useRef(false);
 const lock=useRef(false),alive=useRef(false),generation=useRef(0),retry=useRef<{segment:string;body:Record<string,unknown>}|null>(null);
 const refresh=useCallback(async()=>{
  if(!id)return;const g=++generation.current;const [entry,view,lobby]=await Promise.all([getCampaign(id),request<AdventureView>(api+'/adventure'),request<AdventureLobby>(api+'/lobby')]);
  if(view.next.campaignId!==id||lobby.campaignId!==id)throw Error('Unexpected campaign scope.');
  if(alive.current&&g===generation.current){setData({entry,view,lobby});if(retry.current&&retry.current.body.expectedRevision!==lobby.revision)retry.current=null;}
 },[id,api]);
 const realtime=useRealtime({campaignId:id,enabled:data?.entry.campaign.playMode==='multiplayer',world:false,
  onRevision:notice=>{if(['lobby','adventure'].includes(notice.scope)&&!lock.current)void refresh().catch(e=>setError(e.message));},
  onFallbackSync:()=>{if(!lock.current)void refresh().catch(e=>setError(e.message));}});
 useEffect(()=>{alive.current=true;try{const s=JSON.parse(sessionStorage.getItem('pokemondnd-world-party:'+id)??'null');if(s&&Array.isArray(s.ids)&&typeof s.leader==='string')setSelection(s)}catch{};const read=()=>{if(!lock.current)void refresh().catch(e=>setError(e.message));};read();return()=>{alive.current=false;generation.current++;}},[id,refresh]);
 useEffect(()=>{
  if(!data)return;
  if(data.lobby.open){sawOpen.current=true;return;}
  // Initial loads of an already-started adventure remain on the resume screen.
  // Only a confirmed launch observed in this lobby triggers automatic entry.
  if(entering.current||!data.view.world||data.view.next.revision<data.lobby.revision)return;
  entering.current=true;
  void router.replace(adventureEntry(data.view,base,process.env.NODE_ENV==='development')).catch(()=>{entering.current=false;setError('Adventure started. Use Enter adventure to continue.');});
 },[data,base,router]);
 useEffect(()=>{if(!data)return;setDefinition(old=>data.view.definitions.some(d=>d.id===old)?old:typeof router.query.definition==='string'&&data.view.definitions.some(d=>d.id===router.query.definition)?router.query.definition:data.lobby.definitionId??data.view.definitions[0]?.id??'')},[data,router.query.definition]);
 async function send(segment:string,command:Record<string,unknown>){
  if(lock.current||!data)return false;lock.current=true;setBusy(true);setError('');
  const payload=retry.current??{segment,body:{commandId:crypto.randomUUID(),expectedRevision:data.lobby.revision,command}};retry.current=payload;
  try{await request(api+payload.segment,'POST',payload.body);retry.current=null;await refresh();return true;}
  catch(e){setError(e instanceof Error?e.message:'Action not confirmed');try{await refresh()}catch{}return false;}
  finally{lock.current=false;setBusy(false)}
 }
 if(!data)return <div className="game-container"><GameLink href={base+'/setup'} variant="secondary">Edit setup</GameLink>{error?<p role="alert">{error}</p>:<GameLoadingState>Opening confirmation lobby...</GameLoadingState>}</div>;
 const {entry,view,lobby}=data,own=lobby.players.find(p=>p.own),cfg=entry.campaign;
 if(cfg.playMode==='multiplayer'&&cfg.experienceType==='adventure')return <MultiplayerRoom id={id} entry={entry} view={view} lobby={lobby} busy={busy} error={error} refresh={refresh} send={send} retry={()=>void send('',{})} discard={()=>{retry.current=null;setError('');void refresh().catch(e=>setError(e.message));}} hasRetry={!!retry.current}/>;
 const selected=lobby.definitionTitle??view.definitions.find(d=>d.id===definition)?.title??'Choose an adventure';
 const canInvite=cfg.playMode==='multiplayer'&&(lobby.manager||entry.membership.isPlayer&&cfg.settings.allowPlayerInvites);
 const command=(cmd:LobbyInput['command'])=>void send('/lobby',cmd);
 return <div className="game-container lobby-page">
  <header className="lobby-header">{lobby.open&&own?.ready?<GameButton variant="secondary" disabled={busy||!!retry.current} onClick={()=>command({kind:'unready'})}>Unready to edit</GameButton>:<GameLink href={lobby.open?base+'/setup':'/campaigns'} variant="secondary">{lobby.open?'Edit setup':'Back to adventures'}</GameLink>}<div><small>CONFIRM YOUR EXPEDITION</small><h1>Adventure Lobby</h1></div><span>{lobby.players.filter(p=>p.player).length}/{cfg.settings.maxPlayers} players</span></header>
  {error&&<div className="game-card" role="alert"><p>{error}</p>{retry.current&&<><GameButton disabled={busy} onClick={()=>void send('',{})}>Retry same action</GameButton><GameButton variant="secondary" onClick={()=>{retry.current=null;setError('');void refresh().catch(e=>setError(e.message))}}>Discard and refresh</GameButton></>}</div>}
  <div className="lobby-layout"><section className="lobby-world"><div className="lobby-world-overlay"><small>YOUR DESTINATION</small><h2>{selected}</h2><p>{cfg.playMode==='solo'?'Solo expedition':'Co-op expedition'} · {cfg.settings.difficulty} difficulty</p></div><div className="lobby-world-foot"><FaCompass/> Explore · Discover · Battle</div></section>
  <aside className="game-card lobby-settings"><h2>Prepare adventure</h2>
  <dl><div><dt>Game mode</dt><dd>{cfg.playMode}</dd></div><div><dt>Dungeon Master</dt><dd>{cfg.dmMode}</dd></div><div><dt>Difficulty</dt><dd>{cfg.settings.difficulty}</dd></div><div><dt>Battle rules</dt><dd>Turn-based DND</dd></div><div><dt>Party limit</dt><dd>6 per player</dd></div><div><dt>Wild encounters</dt><dd>Defined by world</dd></div></dl>
  {lobby.open&&lobby.manager&&<><label>Destination<select className="game-field" value={definition} onChange={e=>setDefinition(e.target.value)}>{view.definitions.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label><GameButton variant="secondary" disabled={busy||!!retry.current||!definition} onClick={()=>command({kind:'configure',definitionId:definition})}>{lobby.definitionId?'Confirm settings again':'Confirm destination'}</GameButton><small>Changing the destination or reconfirming settings resets readiness.</small></>}
  {canInvite&&lobby.open&&<details><summary>Invite players</summary><Invitations id={id} compact blocked={campaignInvitationBlock(cfg)}/></details>}
  {lobby.open&&own?.player&&(own.ready?<GameButton variant="secondary" disabled={busy||!!retry.current} onClick={()=>command({kind:'unready'})}>Not ready / edit party</GameButton>:<GameButton disabled={busy||!!retry.current||!lobby.definitionId||!selection?.ids.length||!selection?.leader} onClick={()=>{if(selection&&lobby.definitionId)command({kind:'ready',definitionId:lobby.definitionId,...selection})}}>Ready up</GameButton>)}
  {lobby.open&&lobby.manager&&<GameButton className="lobby-launch" disabled={busy||!!retry.current||!lobby.canStart} onClick={()=>{if(lobby.definitionId)void send('/lifecycle',{kind:'begin',definitionId:lobby.definitionId,lobby:true})}}><FaCompass/> Start adventure</GameButton>}
  {!lobby.open&&<GameLink href={adventureEntry(view,base)}>{view.world?.status==='completed'||view.world?.status==='ended'?'View Battle Journal':'Enter adventure'}</GameLink>}
  {lobby.open&&!lobby.canStart&&<p role="status"><FaLock/> Waiting for confirmed destination and all active players.</p>}
  {cfg.playMode==='multiplayer'&&<small>Explore Bellwater together with shared Pokemon movement. Adventure interactions and encounter control remain in the existing adventure and battle screens.</small>}
  </aside></div>
  <section className="lobby-player-list"><h2><FaUsers/> Confirmed players</h2>{lobby.players.map(p=><article className="game-card lobby-player" key={p.memberId}><header><strong>{p.name}{p.own?' (You)':''}</strong><small>{p.host?'Host':p.player?'Explorer':'GM'}</small><span data-ready={p.ready}>{p.player?p.ready?<><FaCheck/> Ready</>:'Not ready':'GM'}</span></header><div className="lobby-pokemon-list">{p.party.map(pk=><div key={pk.id}><PokemonSprite name={pk.name} number={pk.number}/><b>{pk.name}{p.leader===pk.id?' ★':''}</b><small>Lv. {pk.level} · {pk.hp}/{pk.max} HP</small><small>{pk.moves.join(', ')||'No equipped moves'}</small></div>)}</div>{!p.party.length&&p.player&&<p>Waiting for player to confirm their Pokemon.</p>}</article>)}</section>
 </div>;
}
