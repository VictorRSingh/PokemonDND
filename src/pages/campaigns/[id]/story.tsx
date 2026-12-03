import Head from 'next/head';
import {useRouter} from 'next/router';
import {useEffect,useState} from 'react';
import {requireSession} from '@/lib/require-session';
import {request} from '@/lib/game-client';
import {storyChapters} from '@/lib/story';
import type {AdventureView} from '@/lib/adventure-view';
import {GameLink,GameLoadingState} from '@/components/game/GameUI';
export const getServerSideProps=requireSession;
export default function StoryHub(){
 const router=useRouter(),id=typeof router.query.id==='string'?router.query.id:'',base='/campaigns/'+encodeURIComponent(id);
 const [view,setView]=useState<AdventureView>(),[error,setError]=useState('');
 useEffect(()=>{if(!id)return;const abort=new AbortController();setView(undefined);setError('');request<AdventureView>('/api'+base+'/adventure').then(v=>{if(!abort.signal.aborted&&v.next.campaignId===id)setView(v)}).catch(e=>{if(!abort.signal.aborted)setError(e.message)});return()=>abort.abort()},[id,base]);
 const finished=view?.world?.status==='completed',running=view?.world?.status==='running'&&view.campaign.status==='active';
 return <main className="game-container story-page"><Head><title>Story chapters | Pokemon DND</title></Head><GameLink href="/campaigns" variant="secondary">Back to adventures</GameLink>{error?<p role="alert">{error}</p>:!view?<GameLoadingState>Loading story.</GameLoadingState>:!view.campaign.storyVersion?<section className="game-card"><h1>Not a story save</h1><GameLink href={base+'/history'}>Adventure journal</GameLink></section>:<>
 <header className="rpg-hero"><div className="rpg-hero-copy"><small>STORY MODE</small><h1>{view.campaign.name}</h1><p>{finished?'Bellwater is complete. Your party and inventory are saved.':'Your journey through the region awaits.'}</p></div></header>
 <section className="game-card story-summary"><div><strong>{finished?1:0} / {storyChapters.length}</strong><small>Chapters completed</small></div><div><strong>0 / 8</strong><small>Gym badges (gyms not yet available)</small></div><GameLink href={base+'/pokemon'} variant="secondary">Story collection</GameLink><GameLink href={base+'/history'} variant="secondary">Battle journal</GameLink></section>
 <section className="story-chapters" aria-label="Story chapters">{storyChapters.map(ch=><article className="game-card" key={ch.number} data-chapter-status={ch.number===1?finished?'complete':'current':'locked'}><small>CHAPTER {ch.number}</small><h2>{ch.title}</h2><p>{ch.milestone}</p>{ch.number===1?(running?<GameLink href={base+'/world'}>Continue Chapter 1</GameLink>:<GameLink href={base+'/history'} variant="secondary">{finished?'Completed - View journal':'View journal'}</GameLink>):<span>{finished&&ch.number===2?'Next chapter - In development':'Locked - In development'}</span>}</article>)}</section>
 </>}</main>;
}
