import type {GetServerSideProps} from 'next';
import Head from 'next/head';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {useEffect,useRef,useState} from 'react';
import {FaBookOpen,FaCompass,FaCrosshairs,FaMap,FaTools,FaUsers} from 'react-icons/fa';
import {requireSession} from '@/lib/require-session';
import {isEncounterId,savedBattleHref} from '@/lib/campaign-adventure';
import {archiveDate,encounterTitle,eventDetail,resultsHref,type RecordedEvent} from '@/lib/battle-results';
import {modeLabel} from '@/lib/campaign-client';
import {gmSections,removalBlock,type GMEncounter,type GMOverview,type GMSection} from '@/lib/gm-center';
import {request} from '@/lib/game-client';
import {GameBadge,GameButton,GameLink,GameLoadingState} from '@/components/game/GameUI';
import CampaignLayout from '@/components/campaign/CampaignLayout';
import CampaignDialog from '@/components/campaign/CampaignDialog';
import CreateEncounter from '@/components/campaign/CreateEncounter';
import GMOpponents from '@/components/campaign/GMOpponents';
import GMParty from '@/components/campaign/GMParty';
import GMSettings from '@/components/campaign/GMSettings';

export const getServerSideProps:GetServerSideProps=async context=>{
 const access=await requireSession(context);
 if(!('props' in access))return access;
 const props=await access.props;
 const id=context.params?.id;
 if(!isEncounterId(id))return {notFound:true};
 try{
  const {requireCampaignMember,campaignPermissions}=await import('@/services/campaign-permissions');
  const permissions=campaignPermissions(await requireCampaignMember(props.session.user.id,id));
  if(!permissions.owner&&!permissions.dm)return {notFound:true};
  return {props:{...props,campaignId:id}};
 }catch{return {notFound:true};}
};

const sections={
 overview:{label:'Overview',title:'GM Control Center',description:'Prepare encounters and oversee your campaign.',icon:FaCompass},
 encounters:{label:'Encounters',title:'Battle encounters',description:'Open preparations, resume battles and revisit saved results.',icon:FaCrosshairs},
 bestiary:{label:'Bestiary',title:'Enemy bestiary',description:'Choose an encounter and prepare its opposing team.',icon:FaBookOpen},
 party:{label:'Party',title:'Campaign party',description:'Inspect campaign trainers and visible saved Pokémon.',icon:FaUsers},
 settings:{label:'DM settings',title:'Dungeon Master settings',description:'Review campaign defaults and encounter overrides.',icon:FaTools},
 live:{label:'Live encounter',title:'Live encounter',description:'Choose a saved battle and open its existing tactical HUD.',icon:FaMap},
};
const statusLabels={setup:'Preparing',active:'In progress',paused:'Paused',completed:'Completed'};
type LiveDetails={state:{id:string;status:string;combatants:{id:string;name:string;currentHP:number;maximumHP:number;kind:string;deployment?:string}[];turn?:{round:number}};events:RecordedEvent[];lobby?:{owners:Record<string,string>;ready:Record<string,boolean>}|null};

export default function GMCenter({campaignId}:{campaignId:string}){
 const router=useRouter();
 const base='/campaigns/'+encodeURIComponent(campaignId);
 const home=base+'/gm';
 const section=gmSections.find(value=>value===router.query.section)??'overview';
 const archived=section==='encounters'&&router.query.archived==='1';
 const selected=typeof router.query.encounter==='string'?router.query.encounter:'';
 const page=typeof router.query.page==='string'?Math.max(0,Math.min(100000,Math.floor(Number(router.query.page)||0))):0;
 const [data,setData]=useState<GMOverview>();
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const [notice,setNotice]=useState('');
 const [confirmation,setConfirmation]=useState<GMEncounter>();
 const [operation,setOperation]=useState<'terminate'|'archive'|'restore'>('terminate');
 const [mutationError,setMutationError]=useState('');
 const [busy,setBusy]=useState(false);
 const [loadedView,setLoadedView]=useState('');
 const lock=useRef(false);
 const ticket=useRef(0);
 const trigger=useRef<HTMLButtonElement|null>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 function href(next:GMSection,encounter='',pageIndex=0,showArchive=false){
  const query=new URLSearchParams();
  if(next!=='overview')query.set('section',next);
  if(showArchive)query.set('archived','1');
  if(encounter)query.set('encounter',encounter);
  if(pageIndex)query.set('page',String(pageIndex));
  return home+(query.size?'?'+query:'');
 }
 const viewKey=JSON.stringify([base,page,archived]);
 async function load(background=false){
  const generation=++ticket.current;
  if(!background){setLoading(true);setError('');}
  try{
   const result=await request<GMOverview>('/api'+base+'/encounters?overview=gm&page='+page+(archived?'&archived=1':''));
   if(generation===ticket.current){setData(result);setLoadedView(viewKey);setError('');}
  }catch(error){
   if(generation===ticket.current)setError(error instanceof Error?error.message:'Cannot load GM controls.');
   throw error;
  }finally{if(generation===ticket.current)setLoading(false);}
 }
 const refreshCurrent=useRef(load);
 refreshCurrent.current=load;
 useEffect(()=>{
  void load().catch(()=>{});
  const timer=setInterval(()=>{if(!lock.current&&!document.hidden)void refreshCurrent.current(true).catch(()=>{});},4000);
  return()=>{ticket.current++;clearInterval(timer);};
 },[base,page,archived]);
 function close(removed=false){
  if(lock.current&&!removed)return;
  setConfirmation(undefined);
  requestAnimationFrame(()=>{if(!removed&&trigger.current?.isConnected)trigger.current.focus();else heading.current?.focus();});
 }
 async function updateEncounter(){
  if(!confirmation||lock.current)return;
  lock.current=true;ticket.current++;setBusy(true);setNotice('');setMutationError('');
  try{
   await request('/api'+base+'/encounters/'+confirmation.id,'PATCH',{action:operation,expectedVersion:confirmation.version,...(operation!=='terminate'?{expectedUpdatedAt:confirmation.updatedAt}:{})});
   setData(current=>current&&operation!=='terminate'?{...current,encounters:current.encounters.filter(row=>row.id!==confirmation.id)}:current);
   setNotice(operation==='archive'?'Encounter archived. Saved data and history are retained.':operation==='restore'?'Encounter restored to the encounter list.':'Preparation ended. Its record is kept in the journal.');close(true);
  }catch(error){
   setMutationError(error instanceof Error?error.message:'Could not update the encounter.');
  }finally{lock.current=false;setBusy(false);void refreshCurrent.current().catch(()=>{});}
 }
 const title=sections[section];
 if(!data)return <div className="game-container">
  <GameLink href={base} variant="secondary">Return to Headquarters</GameLink>
  {error?<p role="alert">{error} <GameButton onClick={()=>void load().catch(()=>{})}>Try again</GameButton></p>:<GameLoadingState>Opening GM Control Center…</GameLoadingState>}
 </div>;
 const matchingRows=loadedView===viewKey?data.encounters:[];
 const preparations=matchingRows.filter(row=>row.status==='setup'&&!row.archivedAt);
 const live=matchingRows.filter(row=>row.status==='active'||row.status==='paused');
 const newEncounter=<CreateEncounter campaignId={campaignId} campaignActive={data.campaignActive} canCreate={data.canCreate} onCheck={page===0?load:undefined}/>;
 function cards(rows:GMEncounter[]){
  return rows.length?rows.map(row=><article className="gm-entry" key={row.id}>
   <header className="gm-row gm-between"><div><h3>{encounterTitle(row.kind)}</h3><GameBadge tone={row.status==='active'?'green':row.status==='setup'?'amber':'neutral'}>{row.cancelled?'Cancelled':statusLabels[row.status]}</GameBadge></div>
    <small>{row.owned?'Owned by you':'Owned by another account'} · #{row.id.slice(-8)}</small></header>
   <p>{archiveDate(row.updatedAt)??'Update time unavailable'} · {row.combatants} registered combatants{row.readiness?' · '+row.readiness.ready+'/'+row.readiness.total+' trainers ready':''}</p>
   {row.archivedAt&&<p>Archived {archiveDate(row.archivedAt)??'at an unavailable time'}</p>}
   <div className="gm-row">
    {(!row.archivedAt||row.status==='completed')&&<GameLink href={row.status==='completed'?resultsHref(campaignId,row.id):savedBattleHref(campaignId,row.id)}>{row.status==='completed'?'View results':row.status==='setup'?'Open preparation':'Resume battle'}</GameLink>}
    {!row.archivedAt&&row.status==='setup'&&row.canManage&&<>
     <GameLink href={href('bestiary',row.id,page)} variant="secondary">Opponents</GameLink>
     <GameButton variant="secondary" disabled={busy||loading} onClick={event=>{trigger.current=event.currentTarget;setMutationError('');setOperation('terminate');setConfirmation(row);}}>Cancel preparation</GameButton>
    </>}
    {row.owned&&row.canManage&&<GameButton className={row.archivedAt?undefined:'gm-danger'} variant="secondary" disabled={busy||loading||!!removalBlock(row)} onClick={event=>{trigger.current=event.currentTarget;setMutationError('');setOperation(row.archivedAt?'restore':'archive');setConfirmation(row);}}>{row.archivedAt?'Restore encounter':row.status==='completed'&&!row.cancelled?'Archive encounter':'Remove encounter'}</GameButton>}
   </div>
   {row.owned&&row.canManage&&removalBlock(row)&&<p className="gm-note">{removalBlock(row)}</p>}
  </article>):<p>{archived?'No archived encounters on this page.':'No saved encounters on this page.'}</p>;
 }
 return <CampaignLayout base={base} view="gm" isPlayer={data.isPlayer} hasTools onOpen={panel=>void router.push(base+'?panel='+panel)}>
  <Head><title>{title.title} | {data.campaignName}</title></Head>
  <nav className="gm-nav" aria-label="GM sections">{gmSections.map(value=>{
   const Icon=sections[value].icon;
   return <Link key={value} href={href(value)} aria-current={section===value?'page':undefined}><Icon aria-hidden="true"/>{sections[value].label}</Link>;
  })}</nav>
  <header className="gm-hero"><p className="campaign-kicker">{data.campaignName} · Game Master</p><h1 ref={heading} tabIndex={-1}>{title.title}</h1><p>{title.description}</p></header>
  {loading&&<p role="status">Refreshing encounters…</p>}
  {error&&<p role="alert">Could not refresh encounters. {loadedView===viewKey&&'Showing the last confirmed list. '}{error} <GameButton variant="secondary" onClick={()=>void load().catch(()=>{})}>Try again</GameButton></p>}
  {notice&&<p role="status">{notice}</p>}
  {section==='overview'&&<>
   <div className="gm-grid gm-metrics">{[['Active encounters',data.activeCount],['Preparing',data.counts.preparing],['Registered trainers',data.trainerCount]].map(([label,value])=><div className="gm-panel" key={label}><strong>{value??'Unavailable'}</strong><p>{label}</p></div>)}</div>
   <div className="gm-grid gm-two"><section className="gm-panel"><h2>Encounter activity</h2>{cards(matchingRows.slice(0,4))}<div className="gm-row">{newEncounter}<GameLink href={href('encounters')} variant="secondary">All encounters</GameLink></div></section>
    <GMParty campaignId={campaignId} canPlay={data.isPlayer} compact/>
   </div>
   <div className="gm-grid gm-two"><section className="gm-panel"><h2>Dungeon Master</h2><p>{modeLabel(data.dmMode)} · {data.difficulty} difficulty</p><GameLink href={href('settings')} variant="secondary">Configure DM</GameLink></section>
    <section className="gm-panel"><h2>Quick controls</h2><div className="gm-row"><GameLink href={href('bestiary')} variant="secondary">Enemy bestiary</GameLink><GameLink href={href('live')} variant="secondary">Live controls</GameLink></div></section></div>
  </>}
  {section==='encounters'&&<section className="gm-panel"><div className="gm-row gm-between"><h2>{archived?'Archived encounters':'Campaign encounters'}</h2>{!archived&&newEncounter}</div><nav className="gm-row gm-archive-nav" aria-label="Encounter views"><Link href={href('encounters')} aria-current={!archived?'page':undefined}>Encounters ({data.counts.preparing+data.counts.ongoing+data.counts.completed})</Link><Link href={href('encounters','',0,true)} aria-current={archived?'page':undefined}>Archived ({data.archivedCount??0})</Link></nav>{loadedView===viewKey?cards(matchingRows):!error&&<GameLoadingState>Opening encounter view</GameLoadingState>}<GameLink href={base+'/encounters'} variant="secondary">Battle management</GameLink></section>}
  {section==='bestiary'&&<GMOpponents campaignId={campaignId} preparations={preparations} selected={selected} canEdit={data.campaignActive}
   onSelect={id=>void router.push(href('bestiary',id,page),undefined,{shallow:true})} onChange={()=>void load().catch(()=>{})}/>}
  {section==='party'&&<GMParty campaignId={campaignId} canPlay={data.isPlayer}/>}
  {section==='settings'&&<GMSettings campaignId={campaignId} data={data} preparations={preparations} onChange={load}/>}
  {section==='live'&&<LivePanel base={base} campaignId={campaignId} live={live} selected={selected} onSelect={id=>void router.push(href('live',id,page),undefined,{shallow:true})}/>}
  {(['encounters','bestiary','settings','live'] as GMSection[]).includes(section)&&(page>0||data.hasMore)&&<nav className="gm-row" aria-label="GM encounter pages">
   {page>0&&<GameLink href={href(section,'',page-1,archived)} variant="secondary">Previous page</GameLink>}<span>Page {page+1}</span>{data.hasMore&&<GameLink href={href(section,'',page+1,archived)} variant="secondary">Next page</GameLink>}</nav>}
  {confirmation&&<CampaignDialog title={operation==='restore'?'Restore encounter?':operation==='archive'?'Archive encounter?':'Cancel preparation?'} onClose={()=>close()}>
   <p>{encounterTitle(confirmation.kind)} · #{confirmation.id.slice(-8)}. {operation==='archive'?'This hides the encounter from operational lists. Saved state, events and any existing journal results are retained.':operation==='restore'?'This returns the encounter to management without restarting it or resetting its saved state.':'This ends preparation and keeps the record in the Adventure Journal.'}</p>
   {mutationError&&<p role="alert">{mutationError}</p>}
   <GameButton variant="secondary" disabled={busy} onClick={()=>close()}>{operation==='restore'?'Keep archived':'Keep encounter'}</GameButton>
   <GameButton className="gm-danger" disabled={busy} onClick={()=>void updateEncounter()}>{busy?'Ending…':operation==='archive'?'Confirm archive':operation==='restore'?'Confirm restore':'Confirm cancellation'}</GameButton>
  </CampaignDialog>}
 </CampaignLayout>;
}

function LivePanel({base,campaignId,live,selected,onSelect}:{base:string;campaignId:string;live:GMEncounter[];selected:string;onSelect:(id:string)=>void}){
 const row=live.find(item=>item.id===selected);
 const [details,setDetails]=useState<LiveDetails>();
 const [error,setError]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  setDetails(undefined);setError('');
  if(!row)return;
  let live=true;
  request<LiveDetails>('/api'+base+'/encounters/'+row.id+'?preview=gm').then(data=>{if(live&&data.state.id===row.id)setDetails(data);})
   .catch(error=>{if(live)setError(error.message);});
  return()=>{live=false;};
 },[base,row?.id,retry]);
 const battle=details?.state.id===row?.id?details:undefined;
 return <div className="gm-grid gm-two">
  <section className="gm-panel"><h2>Battlefield</h2>
   {!live.length?<p>No ongoing encounters on this page.</p>:<label>Saved battle <select value={row?.id??''} onChange={event=>onSelect(event.target.value)}>
    <option value="">Choose an ongoing encounter</option>{live.map(item=><option value={item.id} key={item.id}>{encounterTitle(item.kind)} · #{item.id.slice(-8)}</option>)}
   </select></label>}
   {row&&<>
    <p>{encounterTitle(row.kind)} · {statusLabels[row.status]}{battle?.state.turn?' · Round '+battle.state.turn.round:''}</p>
    <GameLink href={battle?.state.status==='completed'?resultsHref(campaignId,row.id):savedBattleHref(campaignId,row.id)+(battle?.state.status==='active'?'&gm=1':'')}>{battle?.state.status==='completed'?'View results':battle?.state.status==='active'?'Open live GM controls':'Open saved encounter'}</GameLink>
    <p className="gm-note">Map editing is available during preparation. Inspect active combatants and use existing GM tools in the live HUD.</p>
   </>}
  </section>
  <section className="gm-panel"><h2>Encounter activity</h2>
   {error?<p role="alert">{error} <GameButton variant="secondary" onClick={()=>setRetry(value=>value+1)}>Try again</GameButton></p>:row&&!battle?<GameLoadingState>Loading encounter…</GameLoadingState>:battle?<>
    <ol className="gm-log">{battle.events.slice(-8).map(event=><li key={event.version}>{eventDetail(event.details).message??event.kind.replaceAll('-',' ')}</li>)}</ol>
    <h3>Encounter combatants</h3>{battle.state.combatants.map(actor=><div className="gm-entry" key={actor.id}><strong>{actor.name}</strong> · {actor.currentHP}/{actor.maximumHP} HP{actor.deployment?' · '+(actor.deployment==='recalled'?'Reserve':'Active'):''}
     {battle.lobby?.owners[actor.id]&&' · '+(battle.lobby.ready[battle.lobby.owners[actor.id]]?'Ready':'Not ready')}</div>)}
   </>:<p>Choose an ongoing encounter to see its recorded activity.</p>}
  </section>
 </div>;
}
