import Head from 'next/head';
import {useState,useRef,useEffect} from 'react';
import {useRouter} from 'next/router';
import {requireSession} from '@/lib/require-session';
import {request} from '@/lib/game-client';
import type {StoryStarter} from '@/lib/story';
import {GameLink,GameButton,PokemonSprite} from '@/components/game/GameUI';
export const getServerSideProps=requireSession;
export default function NewStory(){
 const router=useRouter(),[name,setName]=useState(''),[trainer,setTrainer]=useState(''),[starter,setStarter]=useState<string>(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [catalog,setCatalog]=useState<StoryStarter[]>([]),[loading,setLoading]=useState(true),[catalogError,setCatalogError]=useState(''),[search,setSearch]=useState(''),[type,setType]=useState('');
 useEffect(()=>{let active=true;request<{starters:StoryStarter[]}>('/api/campaigns/story').then(r=>{if(active)setCatalog(r.starters)}).catch(e=>{if(active)setCatalogError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
 const selected=catalog.find(s=>s.id===starter),types=[...new Set(catalog.flatMap(s=>s.types))].sort();
 const filtered=catalog.filter(s=>(!type||s.types.includes(type))&&(!search.trim()||s.name.toLowerCase().includes(search.trim().toLowerCase())||String(s.number)===search.trim().replace(/^#/,'')));
 const pending=useRef<{requestId:string;name:string;trainer:string;starter:string}|null>(null),lock=useRef(false);
 async function start(){if(lock.current||!name.trim()||!trainer.trim()||!starter)return;lock.current=true;setBusy(true);setError('');
  const body=pending.current??{requestId:crypto.randomUUID(),name:name.trim(),trainer:trainer.trim(),starter};pending.current=body;
  try{const saved=await request<{campaignId:string}>('/api/campaigns/story','POST',body);await router.push('/campaigns/'+saved.campaignId+'/world');}
  catch(e){setError(e instanceof Error?e.message:'Unable to start story.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <main className="game-container story-page"><Head><title>A New Beginning | Pokemon DND</title></Head><GameLink href="/campaigns" variant="secondary">Back to adventures</GameLink>
 <header className="rpg-hero"><div className="rpg-hero-copy"><small>STORY MODE / PROLOGUE</small><h1>A New Beginning</h1><p>Your journey begins with one Pokemon. Explore Bellwater, make new friends and build your own team.</p></div></header>
 <form className="game-card story-create" onSubmit={e=>{e.preventDefault();void start()}}><fieldset disabled={busy||!!pending.current}><div className="story-fields"><label>Story save name<input className="game-field" required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label>Trainer name (collection owner)<input className="game-field" required maxLength={100} value={trainer} onChange={e=>setTrainer(e.target.value)}/></label></div>
 <h2>Choose your starter</h2><p>Choose one unevolved Pokemon with Species Rating 1/2 or lower. Your Pokemon is the playable character.</p>
 <div className="story-fields"><label>Search Pokemon<input className="game-field" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name or Pokedex number"/></label><label>Type<select className="game-field" value={type} onChange={e=>setType(e.target.value)}><option value="">All types</option>{types.map(t=><option key={t} value={t}>{t}</option>)}</select></label></div>
 {selected&&<div className="story-picked" aria-live="polite"><PokemonSprite name={selected.name} number={selected.number}/><div><strong>Selected: {selected.name}</strong><small>{selected.types.join(' / ')} | SR {selected.rating} | {selected.hp} HP | AC {selected.ac}</small></div></div>}
 {loading?<p>Loading eligible starters...</p>:catalogError?<p role="alert">{catalogError}</p>:<><p>{filtered.length} of {catalog.length} eligible Pokemon</p><div className="story-starters story-starter-library" role="group" aria-label="Starter Pokemon">{filtered.map(s=><button type="button" key={s.id} className="story-starter" data-species={s.id} aria-pressed={starter===s.id} onClick={()=>setStarter(s.id)}><PokemonSprite number={s.number} name={s.name}/><strong>{s.name}</strong><small>{s.types.join(' / ')}</small><small>SR {s.rating} | HP {s.hp} | AC {s.ac}</small><span>{starter===s.id?'Selected':'Choose'}</span></button>)}</div>{!filtered.length&&<p>No matching Pokemon.</p>}</>}</fieldset>
 <p>Fresh story collection. Starts with five Poke Balls and 1,000 Pokedollars. No personal Pokemon are imported.</p>{error&&<p role="alert">{error} Retry uses the same save request.</p>}<GameButton type="submit" disabled={busy||!name.trim()||!trainer.trim()||!selected}>{busy?'Starting story...':pending.current?'Retry start':'Begin Chapter 1'}</GameButton></form>
 </main>;
}
