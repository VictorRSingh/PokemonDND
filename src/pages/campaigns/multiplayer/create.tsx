import {useState,useRef,type FormEvent} from 'react';
import {useRouter} from 'next/router';
import {FaUsers,FaLock,FaCompass} from 'react-icons/fa';
import {requireSession} from '@/lib/require-session';
import {request} from '@/lib/game-client';
import {ensureBellwaterDestination} from '@/lib/multiplayer-lobby-ui';
import type {CampaignEntry} from '@/lib/campaign-client';
import {GameButton,GameLink} from '@/components/game/GameUI';
export const getServerSideProps=requireSession;
export default function CreateRoom(){
 const router=useRouter(),lock=useRef(false);
 const [name,setName]=useState(''),[max,setMax]=useState(4),[difficulty,setDifficulty]=useState('normal'),[dm,setDm]=useState('automated'),[plays,setPlays]=useState(true),[late,setLate]=useState(false),[invites,setInvites]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[created,setCreated]=useState('');
 async function submit(e:FormEvent){e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{let id=created;
   if(!id){const result=await request<CampaignEntry>('/api/campaigns','POST',{name:name.trim(),playMode:'multiplayer',experienceType:'adventure',dmMode:dm,ownerIsPlayer:dm==='automated'||plays,settings:{maxPlayers:max,difficulty,allowLateJoin:late,allowPlayerInvites:invites}});id=result.campaign.id;setCreated(id);}
   await ensureBellwaterDestination('/api/campaigns/'+id,id,request);
   await router.push('/campaigns/'+id+'/lobby');
  }catch(e){setError(e instanceof Error?e.message:'Unable to finish room setup.');}finally{lock.current=false;setBusy(false);}
 }
 return <main className="game-container mp-hub"><GameLink href="/campaigns/multiplayer" variant="secondary">Back to multiplayer</GameLink><header className="mp-title"><small>STEP 2 OF 3 · HOST ROOM SETUP</small><h1>Host room setup</h1><p>Choose your expedition settings. You can invite your party as soon as the room opens.</p></header><form className="mp-create" onSubmit={submit}><section className="mp-destination"><small>DESTINATION</small><h2>Bellwater: Marsh Expedition</h2><p>A shared pixel-art adventure through Reed Landing, the causeway and the tower.</p></section><section className="game-card mp-form"><fieldset disabled={busy||!!created}><label>Room name<input className="game-field" value={name} onChange={e=>setName(e.target.value)} required maxLength={100} placeholder="Name your expedition"/></label><label><FaUsers/> Maximum players<select className="game-field" value={max} onChange={e=>setMax(Number(e.target.value))}>{Array.from({length:9},(_,i)=>i+2).map(n=><option key={n}>{n}</option>)}</select></label><label>Difficulty<select className="game-field" value={difficulty} onChange={e=>setDifficulty(e.target.value)}>{['easy','normal','hard'].map(d=><option key={d}>{d}</option>)}</select></label><label>Dungeon Master<select className="game-field" value={dm} onChange={e=>setDm(e.target.value)}>{['automated','human','assisted'].map(d=><option key={d}>{d}</option>)}</select></label>{dm!=='automated'&&<label><input type="checkbox" checked={plays} onChange={e=>setPlays(e.target.checked)}/> Host also plays</label>}<p><FaLock/> Private, invitation-only room</p><details><summary>Advanced settings</summary><label><input type="checkbox" checked={late} onChange={e=>setLate(e.target.checked)}/> Allow late joining</label><label><input type="checkbox" checked={invites} onChange={e=>setInvites(e.target.checked)}/> Allow player invitations</label></details></fieldset>{error&&<p role="alert">{error}</p>}{<GameButton type="submit" disabled={busy||(!created&&!name.trim())}><FaCompass/> {busy?'Preparing destination...':created?'Retry room setup':'Create multiplayer lobby'}</GameButton>}</section></form></main>
}
