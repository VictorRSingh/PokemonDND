import {useEffect,useRef,useState} from 'react';
import {FaMobileAlt} from 'react-icons/fa';
type LockableOrientation=ScreenOrientation&{lock?:(orientation:'landscape')=>Promise<void>;unlock?:()=>void};
export default function BattleOrientation(){
 const [portrait,setPortrait]=useState(false),[message,setMessage]=useState('');
 const owned=useRef(false),active=useRef(false),pending=useRef(false);
 async function lock(report:boolean){
  if(pending.current||owned.current)return;
  const orientation=screen.orientation as LockableOrientation|undefined;
  if(!orientation?.lock){if(report)setMessage('Rotate your device for the wide battlefield. Portrait play is supported.');return;}
  pending.current=true;
  try{await orientation.lock('landscape');if(active.current)owned.current=true;else orientation.unlock?.();}
  catch{if(active.current&&report)setMessage('Automatic rotation is unavailable in this browser. Rotate your phone manually.');}
  finally{pending.current=false;}
 }
 useEffect(()=>{
  active.current=true;
  const query=matchMedia('(orientation: portrait) and (max-width: 649px)');
  const update=()=>setPortrait(query.matches);update();
  query.addEventListener('change',update);
  if(matchMedia('(pointer: coarse)').matches||query.matches)void lock(false);
  return()=>{active.current=false;query.removeEventListener('change',update);if(owned.current){(screen.orientation as LockableOrientation|undefined)?.unlock?.();owned.current=false;}};
 },[]);
 return portrait?<div className="world-battle-orientation"><button type="button" onClick={()=>void lock(true)}><FaMobileAlt aria-hidden="true"/> Landscape recommended</button>{message&&<small role="status">{message}</small>}</div>:null;
}
