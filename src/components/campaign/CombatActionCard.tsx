import {useRef,useState,type ReactNode} from 'react';
import CampaignDialog from './CampaignDialog';

export default function CombatActionCard({name,metadata,reason,selected,onSelect,details,onPreview,moveType}:{
 name:string;metadata:string;moveType?:string;reason?:string;selected:boolean;onSelect:()=>void;details?:ReactNode;onPreview?:(preview:boolean)=>void;
}){
 const [expanded,setExpanded]=useState(false);
 const opener=useRef<HTMLButtonElement>(null);
 return <article onMouseEnter={()=>onPreview?.(true)} onMouseLeave={()=>onPreview?.(false)}
  onFocus={()=>onPreview?.(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))onPreview?.(false);}}
  className="combat-action-card" data-move-type={moveType?.toLowerCase()} data-availability={reason?'unavailable':selected?'selected':'available'}>
  <button className="combat-action-primary" type="button" aria-pressed={selected} disabled={!!reason} onClick={onSelect}>
   <strong>{name}</strong><small>{metadata}</small><span>{reason??(selected?'Targeting':'Choose target')}</span>
  </button>
  {details&&<button className="combat-action-details" type="button" ref={opener} aria-label={'Details for '+name} onClick={()=>setExpanded(true)}>ⓘ</button>}
  {expanded&&<CampaignDialog title={name} onClose={()=>{setExpanded(false);requestAnimationFrame(()=>opener.current?.focus());}}>{details}</CampaignDialog>}
 </article>;
}
