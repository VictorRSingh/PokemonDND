import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/router';
import {GameButton,GameLink} from '@/components/game/GameUI';
import CampaignDialog from './CampaignDialog';
import {createdEncounterHref,creationBlock,isAmbiguousCreationStatus} from '@/lib/encounter-management';

const pendingCreations=new Set<string>();
const uncertainCreations=new Set<string>();

export default function CreateEncounter({campaignId,campaignActive,canCreate,onCheck}:{
 campaignId:string;campaignActive:boolean;canCreate:boolean;onCheck?:()=>Promise<void>;
}){
 const router=useRouter();
 const [open,setOpen]=useState(false);
 const [pending,setPending]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [reviewed,setReviewed]=useState(false);
 const [error,setError]=useState('');
 const opener=useRef<HTMLButtonElement>(null);
 const base='/campaigns/'+encodeURIComponent(campaignId);
 const key='pokemon-dnd:encounter-create:'+campaignId;
 const blocked=creationBlock(campaignActive,canCreate);
 useEffect(()=>{
  try{if(sessionStorage.getItem(key))uncertainCreations.add(key);}catch{}
  setUncertain(uncertainCreations.has(key));
 },[key]);
 function setGuard(value:boolean){
  if(value)uncertainCreations.add(key);else uncertainCreations.delete(key);
  try{if(value)sessionStorage.setItem(key,'1');else sessionStorage.removeItem(key);}catch{}
 }
 function close(){
  if(pendingCreations.has(key))return;
  setOpen(false);requestAnimationFrame(()=>opener.current?.focus());
 }
 async function create(){
  if(blocked||uncertainCreations.has(key)||pendingCreations.has(key))return;
  pendingCreations.add(key);setGuard(true);setPending(true);setError('');
  let destination:string|undefined;
  try{
   const response=await fetch('/api'+base+'/encounters',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'wild'}),
   });
   const data=await response.json().catch(()=>null);
   if(!response.ok&&!isAmbiguousCreationStatus(response.status)){
    setGuard(false);setError(typeof data?.error==='string'?data.error:'Encounter creation was rejected.');return;
   }
   if(response.status===201)destination=createdEncounterHref(campaignId,data);
   if(!destination)throw new Error('Uncertain result');
   setGuard(false);
   const opened=await router.push(destination);
   if(!opened)throw new Error('Navigation interrupted');
  }catch{
   if(destination){setError('The encounter was created. Open it below.');setCreated(destination);}
   else {setUncertain(true);setReviewed(false);}
  }finally{pendingCreations.delete(key);setPending(false);}
 }
 const [created,setCreated]=useState<string>();
 async function checkList(){
  try{await onCheck?.();setReviewed(true);}catch{setError('The list could not be refreshed. Check it before trying again.');}
 }
 if(blocked)return <p className="encounter-permission">{blocked}</p>;
 return <>
  <GameButton aria-haspopup="dialog" onClick={event=>{opener.current=event.currentTarget;setError('');setOpen(true);}}>{uncertain?'Check encounter creation':'Create New Encounter'}</GameButton>
  {open&&<CampaignDialog title="New encounter" onClose={close}>
   {uncertain?<><p role="alert">The last request may have created an encounter. Check Battle encounters before creating another.</p>
    {onCheck?<GameButton variant="secondary" onClick={()=>void checkList()}>Refresh encounter list</GameButton>:<GameLink href={base+'/encounters'} variant="secondary">Check Battle encounters</GameLink>}
    {reviewed&&<GameButton variant="secondary" onClick={()=>{setGuard(false);setUncertain(false);setReviewed(false);}}>I checked the list</GameButton>}
   </>:created?<GameLink href={created}>Open created encounter</GameLink>:<>
    <p>Create a wild encounter using the campaign’s current rules. It will open in preparation.</p>
    <GameButton disabled={pending} onClick={()=>void create()}>{pending?'Creating…':'Create encounter'}</GameButton>
   </>}
   {error&&<p role="alert">{error}</p>}
   <GameButton variant="secondary" disabled={pending} onClick={close}>Close</GameButton>
  </CampaignDialog>}
 </>;
}
