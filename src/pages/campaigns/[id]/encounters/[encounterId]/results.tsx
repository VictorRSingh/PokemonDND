import CampaignLayout from '@/components/campaign/CampaignLayout';
import {listMembers} from '@/lib/campaign-client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/router';
import Link from 'next/link';
import BattleResults from '@/components/campaign/BattleResults';
import {createGameDataRegistry,type GameDataRegistry} from '@/engine/data';
import type {BattleArchive} from '@/lib/battle-results';
import {isEncounterId} from '@/lib/campaign-adventure';

export default function Results(){
 const router=useRouter();const {query,asPath}=router;
 const {id,encounterId}=query;
 const [archive,setArchive]=useState<{key:string;data:BattleArchive}>();
 const [registry,setRegistry]=useState<GameDataRegistry>();
 const [trainerImages,setTrainerImages]=useState<Record<string,string>>({});
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 const key=String(id)+'/'+String(encounterId);
 useEffect(()=>{
  if(typeof id!=='string'||typeof encounterId!=='string')return;
  if(!isEncounterId(encounterId)){setError('Encounter not found.');return;}
  const abort=new AbortController();
  setError('');
  fetch('/api/campaigns/'+encodeURIComponent(id)+'/history?entry='+encodeURIComponent(encounterId),{signal:abort.signal}).then(async response=>{
   if(!response.ok)throw new Error(response.status===409?'This encounter is still in progress.':response.status===404||response.status===403||response.status===401?'This battle record is unavailable.':'Unable to load battle results.');
   const data:BattleArchive=await response.json();
   if(!abort.signal.aborted)setArchive({key,data});
  }).catch(error=>{if(!abort.signal.aborted)setError(error.message);});
  return()=>abort.abort();
 },[id,encounterId,key,attempt]);
 useEffect(()=>{
  const abort=new AbortController();
  Promise.all(['pokemon_master_list','move_list','nature_list'].map(name=>fetch('/data/'+name+'.json',{signal:abort.signal}).then(r=>r.json()))).then(([p,m,n])=>{if(!abort.signal.aborted)setRegistry(createGameDataRegistry(p,m,n));}).catch(()=>{});
  return()=>abort.abort();
 },[]);
 useEffect(()=>{
  const owners=archive?.key===key?archive.data.trainerOwners:undefined;
  setTrainerImages({});
  if(typeof id!=='string'||!owners||!Object.keys(owners).length)return;
  let live=true;
  listMembers(id).then(members=>{
   if(live)setTrainerImages(Object.fromEntries(Object.entries(owners).flatMap(([actor,memberId])=>{
    const image=members.find(member=>member.id===memberId)?.image;
    return image?[[actor,image]]:[];
   })));
  }).catch(()=>{});
  return()=>{live=false;};
 },[id,key,archive]);
 const base='/campaigns/'+encodeURIComponent(String(id??''));
 const content=<main className="archive-page">{error?<section className="archive-empty"><h1>Battle results unavailable</h1><p role="alert">{error}</p><button onClick={()=>setAttempt(value=>value+1)}>Try again</button> <Link href={base+'/history'}>Adventure Journal</Link>{error.includes('in progress')&&<> · <Link href={base+'/battle?encounter='+encodeURIComponent(String(encounterId))}>Open encounter</Link></>}</section>:archive?.key===key?<BattleResults key={key} archive={archive.data} campaignId={String(id)} encounterId={String(encounterId)} registry={registry} trainerImages={trainerImages} search={asPath.split('?')[1]}/>:<p role="status">Opening battle results…</p>}</main>;
 const capabilities=archive?.key===key?archive.data.capabilities:undefined;
 return capabilities?<CampaignLayout base={base} view="history" isPlayer={capabilities.player} hasTools={capabilities.owner||capabilities.dm} onOpen={panel=>void router.push(base+'?panel='+panel)}>{content}</CampaignLayout>:content;
}
