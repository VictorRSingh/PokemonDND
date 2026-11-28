import {useEffect,useState} from 'react';
import {useRouter} from 'next/router';
import {GameLink} from '@/components/game/GameUI';
import CampaignLayout from '@/components/campaign/CampaignLayout';
import type { AdventureView } from '@/lib/adventure-view';
import {archiveDate,archivedParty,archivedLog,encounterTitle,outcome,outcomeLabels,resultsHref,type JournalRow} from '@/lib/battle-results';

type Journal={campaignName:string;rows:JournalRow[];hasMore:boolean;active:{id:string;kind:string;status:string}[]};
const categories=['all','victory','defeat','terminated','draw','unknown'] as const;
const value=(input:string|string[]|undefined)=>typeof input==='string'?input:'';


function JournalPreview({entry,href}:{entry:JournalRow;href:string}){return <><h2>{encounterTitle(entry.kind)}</h2><p>{outcomeLabels[outcome(entry.summary.result)]} · {entry.source==='legacy'?'Legacy summary':'Server recorded'}</p>
    <h3>Recorded combatants</h3><ul>{archivedParty(entry.summary).map(actor=><li key={actor.id}>{actor.name} · {actor.currentHP}/{actor.maximumHP} HP</li>)}</ul>
    <h3>Recent battle events</h3>{archivedLog(entry.summary).length?<ol>{archivedLog(entry.summary).slice(-4).map((line,index)=><li key={index}>{line}</li>)}</ol>:<p>No archived log excerpt.</p>}
    <GameLink href={href}>View Results</GameLink></>;}

export default function AdventureJournal(){
 const router=useRouter();
 const id=value(router.query.id);
 const query=value(router.query.q);
 const oldest=value(router.query.oldest)==='1';
 const requestedFilter=value(router.query.filter);
 const filter=categories.find(item=>item===requestedFilter)??'all';
 const page=Math.floor(Math.max(0,Math.min(100000,Number(value(router.query.page))||0)));
 const selection=value(router.query.entry);
 const [search,setSearch]=useState(query);
 const [data,setData]=useState<Journal>();
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [retry,setRetry]=useState(0);
 const [story,setStory]=useState<AdventureView>();
 useEffect(()=>{
  if(!id)return;
  const abort=new AbortController();
  setStory(undefined);
  void fetch('/api/campaigns/'+encodeURIComponent(id)+'/adventure',{signal:abort.signal,cache:'no-store'})
   .then(async response=>{
    if(!response.ok)return;
    const result:AdventureView=await response.json();
    if(!abort.signal.aborted&&result.next?.campaignId===id&&Array.isArray(result.journal))setStory(result);
   }).catch(()=>{});
  return()=>abort.abort();
 },[id]);
 useEffect(()=>setSearch(query),[query]);
 const params=new URLSearchParams({page:String(page),filter,q:query.slice(0,120)});
 if(oldest)params.set('oldest','1');
 const request=params.toString();
 useEffect(()=>{
  if(!id)return;
  const abort=new AbortController();
  setLoading(true);setError('');
  fetch('/api/campaigns/'+encodeURIComponent(id)+'/history?'+request,{signal:abort.signal}).then(async response=>{
   if(!response.ok)throw new Error(response.status===403||response.status===401?'This adventure journal is unavailable.':'Unable to load encounters.');
   const result:Journal=await response.json();
   if(!abort.signal.aborted)setData(result);
  }).catch(error=>{if(!abort.signal.aborted){setError(error.message);setData(undefined);}}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});
  return()=>abort.abort();
 },[id,request,retry]);
 function update(patch:Record<string,string|undefined>){
  const next={...router.query,...patch};
  Object.keys(next).forEach(key=>{if(next[key]===undefined||next[key]==='')delete next[key];});
  void router.push({pathname:router.pathname,query:next},undefined,{shallow:true,scroll:false});
 }
 const selected=data?.rows.find(row=>row.id===selection)??data?.rows[0];
 const base='/campaigns/'+encodeURIComponent(id);
 const makeResults=(entry:JournalRow)=>resultsHref(id,entry.id)+'?'+request;
 const journal=<main className="archive-page adventure-journal">
  <header className="archive-banner"><p>{data?.campaignName}</p><h1>Adventure Journal</h1><p>Revisit story outcomes and completed battles.</p><GameLink href={base} variant="secondary">Return to Headquarters</GameLink></header>
  {story&&story.journal.length>0&&<section className="campaign-panel adventure-journal-preview"><h2>Adventure events</h2><ol>
   {story.journal.map(event=><li key={event.revision}><p>{event.message}</p><small>{archiveDate(event.createdAt)??'Date unavailable'}</small></li>)}
  </ol></section>}
  <form className="journal-search" onSubmit={event=>{event.preventDefault();update({q:search.trim(),page:undefined,entry:undefined});}}>
   <label>Find an encounter<input type="search" value={search} maxLength={120} onChange={event=>setSearch(event.target.value)} placeholder="Encounter name or identifier"/></label>
   <button type="submit">Search</button>
   <label>Sort<select value={oldest?'1':'0'} onChange={event=>update({oldest:event.target.value==='1'?'1':undefined,page:undefined,entry:undefined})}><option value="0">Newest first</option><option value="1">Oldest first</option></select></label>
  </form>
  <div className="journal-buttons" role="group" aria-label="Outcome filter">{categories.map(category=><button key={category} aria-pressed={category===filter} onClick={()=>update({filter:category,page:undefined,entry:undefined})}>{category==='all'?'All completed':outcomeLabels[category]}</button>)}</div>
  {loading?<p role="status">Loading journal…</p>:error?<section className="archive-empty"><p role="alert">{error}</p><button onClick={()=>setRetry(value=>value+1)}>Try again</button></section>:<>
  {data?.active.length? <details className="journal-active"><summary>Unfinished encounters</summary>{data.active.map(row=><div key={row.id}><strong>{encounterTitle(row.kind)} · {row.status==='setup'?'Preparing':row.status==='paused'?'Paused':'In progress'}</strong><GameLink href={base+'/battle?encounter='+encodeURIComponent(row.id)} variant="secondary">{row.status==='setup'?'Open preparation':'Resume encounter'}</GameLink></div>)}</details>:null}
  {data?.rows.length?<div className="journal-columns">
   <section aria-label="Completed encounters" className="journal-list">{data.rows.map(row=>{
    const category=outcome(row.summary.result);
    return <article key={row.id} data-outcome={category}><button aria-pressed={selected?.id===row.id} onClick={()=>update({entry:row.id})}><strong>{encounterTitle(row.kind)}</strong><span>{outcomeLabels[category]}</span><small>{archiveDate(row.createdAt,true)??'Date unavailable'} · Final round {row.summary.round} · {archivedParty(row.summary).length} combatants</small></button>
     <div className="journal-mobile-result">{selected?.id===row.id?<JournalPreview entry={row} href={makeResults(row)}/>:<GameLink href={makeResults(row)} variant="secondary">View Results</GameLink>}</div></article>;
   })}</section>
   {selected&&<section className="journal-preview" aria-label="Selected encounter">
    <JournalPreview entry={selected} href={makeResults(selected)}/>
   </section>}
  </div>:<section className="archive-empty"><h2>No matching battles</h2><p>{query||filter!=='all'?'Try another search or outcome.':'Completed campaign battles appear here.'}</p></section>}
  {(page>0||data?.hasMore)&&<nav className="journal-buttons" aria-label="Journal pages"><button disabled={page===0} onClick={()=>update({page:String(page-1),entry:undefined})}>Previous</button><span>Page {page+1}</span><button disabled={!data?.hasMore} onClick={()=>update({page:String(page+1),entry:undefined})}>Next</button></nav>}
  </>}
 </main>;
 return story?<CampaignLayout base={base} view="history" isPlayer={story.next.capabilities.player} hasTools={story.next.capabilities.manager}
  onOpen={panel=>void router.push(base+'?panel='+panel)}>{journal}</CampaignLayout>:journal;
}
