import {useCallback,useEffect,useState} from 'react';
import {GameButton} from '@/components/game/GameUI';
import {request} from '@/lib/game-client';
import type {ProgressionView} from '@/services/progression-view';
import {ABILITY_KEYS,type AbilityKey} from '@/engine/data/types';

export default function AdvancementPanel({id,onChanged}:{id:string;onChanged:()=>void}){
 const path='/api/campaigns/'+encodeURIComponent(id)+'/progression';
 const [view,setView]=useState<ProgressionView>(),[error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const refresh=useCallback(()=>request<ProgressionView>(path).then(setView),[path]);
 useEffect(()=>{void refresh().catch(e=>setError(e.message));},[refresh]);
 async function resolve(offer:ProgressionView['offers'][number],option:string|null,points:Partial<Record<AbilityKey,number>>,replacement:string){
  if(busy)return;setBusy(true);setError('');
  try{await request(path,'POST',{kind:'advancement',offerId:offer.id,expectedRevision:offer.revision,option,...(option&&offer.kind==='evolution'?{points}:{}),...(option&&replacement?{replacement}:{})});await refresh();onChanged();}
  catch(e){setError(e instanceof Error?e.message:'Unable to save advancement.');}
  finally{setBusy(false);}
 }
 if(!view?.policy)return error?<p role="alert">{error}</p>:null;
 return <section className="campaign-panel"><h2>Experience &amp; advancement</h2>
 {!view.policy.ruleTableVersion?<p>Save the progression policy to enable the verified XP table for future battles.</p>:<p>Automatic rewards for supported solo battles. Existing levels anchor XP; historical experience is not inferred.</p>}
 {error&&<p role="alert">{error}</p>}
 <div className="capture-stock">{view.xp.map(p=><article key={p.pokemon_id}><div><strong>{view.collection.find(row=>row.id===p.pokemon_id)?.nickname||p.name} · Lv. {p.level}</strong><small>{p.total.toLocaleString()} effective XP · {Number(p.earned_xp).toLocaleString()} earned</small>{p.next!==null?<><progress value={Math.min(p.total,p.next)} max={p.next}/><small>{Math.max(0,p.next-p.total).toLocaleString()} XP to next level</small></>:<small>Maximum level</small>}</div></article>)}</div>
 {view.offers.map(o=><AdvancementChoice key={o.id+':'+o.revision} offer={o} name={view.collection.find(p=>p.id===o.pokemon_id)?.nickname||view.collection.find(p=>p.id===o.pokemon_id)?.name||'Trainer'} disabled={busy||!view.active} resolve={(option,points,replacement)=>void resolve(o,option,points,replacement)}/>)}
 </section>;
}
function AdvancementChoice({offer,name,disabled,resolve}:{offer:ProgressionView['offers'][number];name:string;disabled:boolean;resolve:(option:string|null,points:Partial<Record<AbilityKey,number>>,replacement:string)=>void}){
 const [choice,setChoice]=useState(''),[points,setPoints]=useState<Partial<Record<AbilityKey,number>>>({}),[replacement,setReplacement]=useState('');
 const budget=offer.points[choice]??0,sum=Object.values(points).reduce((a,b)=>a+b,0);
 return <article className="game-form" style={{marginTop:12}}><h3>{name} · {offer.kind==='evolution'?'Evolution available':'New move or skill'} · Level {offer.trigger_level}</h3>
 <label>Choose<select className="game-field" value={choice} onChange={e=>{setChoice(e.target.value);setPoints({});}}><option value="">Choose an option</option>{offer.options.map(o=><option key={o} value={o}>{o.replace(/-/g,' ')}</option>)}</select></label>
 {choice&&offer.kind==='evolution'&&<><p>Allocate {budget} evolution ability points ({sum} allocated).</p>{ABILITY_KEYS.map(key=><label key={key}>{key.toUpperCase()}<input className="game-field" type="number" min={0} max={budget} value={points[key]??0} onChange={e=>setPoints({...points,[key]:Math.max(0,Math.min(budget,Math.floor(Number(e.target.value)||0)))})}/></label>)}</>}
 {choice&&offer.kind==='move'&&<label>Replace existing move (required if four moves are known)<input className="game-field" value={replacement} onChange={e=>setReplacement(e.target.value.toLowerCase().trim().replace(/\s+/g,'-'))} placeholder="e.g. scratch"/></label>}
 <div className="campaign-trainer-options"><GameButton disabled={disabled||!choice||offer.kind==='evolution'&&sum!==budget} onClick={()=>resolve(choice,points,replacement)}>Accept advancement</GameButton><GameButton disabled={disabled} variant="secondary" onClick={()=>resolve(null,{},'')}>Decline</GameButton></div></article>;
}
