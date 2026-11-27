import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/router';
import Head from 'next/head';
import CampaignLayout from '@/components/campaign/CampaignLayout';
import CampaignDialog from '@/components/campaign/CampaignDialog';
import CreateEncounter from '@/components/campaign/CreateEncounter';
import {GameBadge,GameButton,GameEmptyState,GameLink,GameLoadingState} from '@/components/game/GameUI';
import {savedBattleHref} from '@/lib/campaign-adventure';
import {archiveDate,encounterTitle} from '@/lib/battle-results';
import type {EncounterOverview,ManagedEncounter} from '@/lib/encounter-management';
import {request} from '@/lib/game-client';

const label={setup:'Preparing',active:'In progress',paused:'Paused',completed:'Completed'};
const shortId=(id:string)=>id.slice(-8);

export default function EncounterManagement(){
 const router=useRouter();
 const id=typeof router.query.id==='string'?router.query.id:'';
 return <EncounterPage key={id} campaignId={id}/>;
}

function EncounterPage({campaignId}:{campaignId:string}){
 const router=useRouter();
 const base='/campaigns/'+encodeURIComponent(campaignId);
 const endpoint='/api'+base+'/encounters';
 const page=typeof router.query.page==='string'?Math.floor(Math.max(0,Math.min(100000,Number(router.query.page)||0))):0;
 const [data,setData]=useState<EncounterOverview>();
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [mutationError,setMutationError]=useState('');
 const [confirmation,setConfirmation]=useState<ManagedEncounter>();
 const [pending,setPending]=useState(false);
 const lock=useRef(false);
 const generation=useRef(0);
 const opener=useRef<HTMLButtonElement|null>(null);
 const listHeading=useRef<HTMLHeadingElement>(null);
 const refreshCurrent=useRef<(background?:boolean)=>Promise<void>>(()=>Promise.resolve());
 async function refresh(background=false){
  if(!campaignId)return;
  const ticket=++generation.current;
  if(!background){setLoading(true);setError('');}
  try{
   const overview=await request<EncounterOverview>(endpoint+'?overview=1&page='+page);
   if(ticket===generation.current){setData(overview);setError('');}
  }catch(error){
   if(ticket===generation.current)setError(error instanceof Error?error.message:'Battle encounters could not be loaded.');
   throw error;
  }finally{if(ticket===generation.current)setLoading(false);}
 }
 refreshCurrent.current=refresh;
 useEffect(()=>{
  void refresh().catch(()=>{});
  const timer=setInterval(()=>{if(!lock.current&&!document.hidden)void refreshCurrent.current(true).catch(()=>{});},4000);
  return()=>{generation.current++;clearInterval(timer);};
 },[endpoint,page,campaignId]);
 function dismiss(removed=false){
  setConfirmation(undefined);
  requestAnimationFrame(()=>{if(!removed&&opener.current?.isConnected)opener.current.focus();else listHeading.current?.focus();});
 }
 async function updateEncounter(target:ManagedEncounter,action:'pause'|'resume'|'terminate'){
  if(lock.current)return;
  lock.current=true;generation.current++;setPending(true);setNotice('');setMutationError('');
  try{
   await request(endpoint+'/'+encodeURIComponent(target.id),'PATCH',{action,expectedVersion:target.version});
   setNotice(action==='pause'?'Battle paused.':action==='resume'?'Battle resumed.':target.status==='setup'?'Preparation ended. Its record stays in the journal.':'Battle ended. Its record stays in the journal.');
   if(action==='terminate')dismiss(true);
  }catch(error){
   setMutationError((error instanceof Error?error.message:'Could not update this encounter.')+' The list is being refreshed.');
   if(action==='terminate')dismiss();
  }finally{
   lock.current=false;setPending(false);
   void refreshCurrent.current().catch(()=>{});
  }
 }
 if(!data)return <div className="game-container">
  <GameLink href={base} variant="secondary">Return to Headquarters</GameLink>
  {error?<GameEmptyState title="Battles unavailable"><p role="alert">{error}</p><GameButton onClick={()=>void refresh().catch(()=>{})}>Try again</GameButton></GameEmptyState>:<GameLoadingState>Opening battle encounters…</GameLoadingState>}
 </div>;
 function changePage(next:number){
  void router.push({pathname:router.pathname,query:{id:campaignId,...(next?{page:String(next)}:{})}},undefined,{shallow:true});
 }
 const groups=[{name:'Preparing encounters',rows:data.encounters.filter(row=>row.status==='setup')},{name:'Ongoing encounters',rows:data.encounters.filter(row=>row.status==='active'||row.status==='paused')}];
 return <CampaignLayout base={base} view="encounters" isPlayer={data.isPlayer} hasTools={data.manager} onOpen={panel=>void router.push(base+'?panel='+panel)}>
  <Head><title>Battle encounters | {data.campaignName}</title></Head>
  <header className="campaign-heading encounter-heading"><div><p className="campaign-kicker">{data.campaignName}</p><h1 ref={listHeading} tabIndex={-1}>Battle encounters</h1><p>Prepare a new battle, join your party or return to an ongoing encounter.</p></div>
  <CreateEncounter key={campaignId} campaignId={campaignId} campaignActive={data.campaignActive} canCreate={data.canCreate} onCheck={page===0?refresh:undefined}/></header>
  <div className="encounter-toolbar" aria-label="Campaign encounter totals">
   <GameBadge>{data.counts.preparing} preparing</GameBadge><GameBadge>{data.counts.ongoing} ongoing</GameBadge>
   {data.manager&&<GameLink href={base+'/gm?section=encounters&archived=1'} variant="secondary">Archived encounters</GameLink>}
   <GameLink href={base+'/history'} variant="secondary">Adventure Journal · {data.counts.completed} completed</GameLink>
  </div>
  {loading&&<p role="status">Refreshing battles…</p>}
  {notice&&<p role="status">{notice}</p>}
  {mutationError&&<p role="alert">{mutationError}</p>}
  {error&&<div className="campaign-panel"><p role="alert">Could not refresh encounters. Showing the last confirmed list. {error}</p><GameButton variant="secondary" onClick={()=>void refresh().catch(()=>{})}>Try again</GameButton></div>}
  {!data.encounters.length&&<GameEmptyState title={page?'No encounters on this page':'No current battles'}><p>{page?'Return to a previous page to see more encounters.':data.counts.completed?'Past battles are in the Adventure Journal.':'Preparations appear here when an eligible campaign member creates one.'}</p></GameEmptyState>}
  {groups.map(group=>group.rows.length>0&&<section key={group.name} className="encounter-group">
   <h2>{group.name}</h2><div className="encounter-grid">{group.rows.map(row=><article key={row.id} className="campaign-panel encounter-card">
    <header><h3>{encounterTitle(row.kind)}</h3><GameBadge tone={row.status==='active'?'green':'neutral'}>{label[row.status]}</GameBadge></header>
    <p>#{shortId(row.id)} · Created {archiveDate(row.createdAt)??'at an unavailable time'}</p>
    <p>{row.combatants} registered combatants{row.readiness?' · '+row.readiness.ready+'/'+row.readiness.total+' trainers ready':''}</p>
    <details><summary>Battle details</summary><p>{row.battlefield==='grid'?'Grid battlefield':'Shared arena'}{row.round?' · Round '+row.round:''}</p><p>Last updated {archiveDate(row.updatedAt)??'at an unavailable time'}</p></details>
    <div className="encounter-toolbar"><GameLink href={savedBattleHref(campaignId,row.id)}>{row.status==='setup'?'Join Battle':'Resume Battle'}</GameLink>
    {row.canManage&&row.status==='active'&&<GameButton disabled={pending||loading} variant="secondary" onClick={()=>void updateEncounter(row,'pause')}>Pause</GameButton>}
    {row.canManage&&row.status==='paused'&&data.campaignActive&&<GameButton disabled={pending||loading} variant="secondary" onClick={()=>void updateEncounter(row,'resume')}>Unpause</GameButton>}
    {row.canManage&&<GameButton disabled={pending||loading} variant="secondary" aria-haspopup="dialog" onClick={event=>{opener.current=event.currentTarget;setConfirmation(row);}}>{row.status==='setup'?'Cancel preparation':'End encounter'}</GameButton>}</div>
   </article>)}</div>
  </section>)}
  {(page>0||data.hasMore)&&<nav className="encounter-toolbar" aria-label="Battle encounter pages"><GameButton variant="secondary" disabled={!page||loading} onClick={()=>changePage(page-1)}>Previous</GameButton><span>Page {page+1}</span><GameButton variant="secondary" disabled={!data.hasMore||loading} onClick={()=>changePage(page+1)}>Next</GameButton></nav>}
  {confirmation&&<CampaignDialog title={confirmation.status==='setup'?'Cancel preparation?':'End encounter?'} onClose={()=>{if(!lock.current)dismiss();}}>
   <p>{encounterTitle(confirmation.kind)} · #{shortId(confirmation.id)}</p>
   <p>{confirmation.status==='setup'?'This preparation will close and be recorded as ended in the Adventure Journal.':'This ends the battle immediately and saves its existing outcome record.'}</p>
   <GameButton disabled={pending} onClick={()=>void updateEncounter(confirmation,'terminate')}>{pending?'Saving…':confirmation.status==='setup'?'Confirm cancellation':'Confirm end encounter'}</GameButton>
   <GameButton variant="secondary" disabled={pending} onClick={()=>dismiss()}>Keep encounter</GameButton>
  </CampaignDialog>}
 </CampaignLayout>;
}
