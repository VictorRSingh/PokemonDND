import {useEffect,useRef,useState} from 'react';
import {GameButton,GameLink,GameLoadingState,PokemonSprite} from '@/components/game/GameUI';
import {createGameDataRegistry,type GameDataRegistry} from '@/engine/data';
import {prototypeChoices} from '@/engine/core/prototype';
import type {EncounterState} from '@/engine/core/types';
import {request} from '@/lib/game-client';
import {savedBattleHref} from '@/lib/campaign-adventure';
import {encounterTitle} from '@/lib/battle-results';
import type {GMEncounter} from '@/lib/gm-center';

export default function GMOpponents({campaignId,preparations,selected,onSelect,onChange,canEdit}:{
 campaignId:string;preparations:GMEncounter[];selected:string;onSelect:(id:string)=>void;onChange:()=>void;canEdit:boolean;
}){
 const base='/api/campaigns/'+encodeURIComponent(campaignId)+'/encounters/';
 const row=preparations.find(encounter=>encounter.id===selected);
 const [snapshot,setSnapshot]=useState<{state:EncounterState;version:number;archivedAt?:string|null}>();
 const [registry,setRegistry]=useState<GameDataRegistry>();
 const [query,setQuery]=useState('');
 const [page,setPage]=useState(0);
 const [retry,setRetry]=useState(0);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [registryError,setRegistryError]=useState(false);
 const [status,setStatus]=useState('');
 const lock=useRef(false);
 useEffect(()=>{
  let live=true;
  setRegistryError(false);
  Promise.all(['pokemon_master_list','move_list','nature_list'].map(name=>request<object[]>('/data/'+name+'.json')))
   .then(([species,moves,natures])=>{if(live)setRegistry(createGameDataRegistry(species,moves,natures));})
   .catch(()=>{if(live)setRegistryError(true);});
  return()=>{live=false;};
 },[retry]);
 useEffect(()=>{
  if(!row)return;
  let live=true;
  setError('');setSnapshot(undefined);
  request<{state:EncounterState;version:number}>(base+row.id+'?preview=gm').then(value=>{
   if(live&&value.state.id===row.id)setSnapshot(value);
  }).catch(error=>{if(live)setError(error.message);});
  return()=>{live=false;};
 },[base,row?.id,retry]);
 const current=!snapshot?.archivedAt&&snapshot?.state.id===row?.id?snapshot:undefined;
 const opponents=current?.state.combatants.filter(actor=>actor.sideId==='side-1'&&actor.kind==='pokemon')??[];
 const choices=registry?prototypeChoices(registry).filter(choice=>{
  const species=registry.getSpecies(choice.id);
  return [choice.name,String(species?.number??''),...(species?.types??[])].some(term=>term.toLowerCase().includes(query.trim().toLowerCase()));
 }):[];
 async function change(command:{action:'register';side:1;selection:{kind:'species';speciesId:string}}|{action:'remove-setup';actorId:string}){
  if(!row||!current||current.state.status!=='setup'||!canEdit||lock.current)return;
  lock.current=true;setBusy(true);setError('');setStatus('');
  try{
   const next=await request<typeof current>(base+row.id,'POST',{expectedVersion:current.version,command});
   if(next.state.id===row.id)setSnapshot(next);
   setStatus(command.action==='register'?'Opponent added.':'Opponent removed.');
   onChange();
  }catch(error){
   setError(error instanceof Error?error.message:'Opponent could not be updated.');
   try{const latest=await request<typeof current>(base+row.id);if(latest.state.id===row.id)setSnapshot(latest);}catch{}
   onChange();
  }finally{lock.current=false;setBusy(false);}
 }
 return <div className="gm-grid gm-two">
  <section className="gm-panel"><h2>Available Pokémon</h2>
   <label>Preparation <select value={row?.id??''} disabled={busy} onChange={event=>{setStatus('');onSelect(event.target.value);}}>
    <option value="">Choose a preparation</option>{preparations.map(item=><option key={item.id} value={item.id}>{encounterTitle(item.kind)} · #{item.id.slice(-8)}</option>)}
   </select></label>
   {!preparations.length&&<p>There are no preparations on this page. Create one from Encounters or browse another page.</p>}
   <label>Search species <input type="search" value={query} onChange={event=>{setQuery(event.target.value);setPage(0);}}/></label>
   {registryError?<p role="alert">Species data could not be loaded. <GameButton onClick={()=>setRetry(value=>value+1)}>Try again</GameButton></p>:!registry?<GameLoadingState>Loading species…</GameLoadingState>:<>
    {!choices.length&&<p>No matching species.</p>}
    {choices.slice(page*12,page*12+12).map(choice=>{
     const species=registry.getSpecies(choice.id);
     return <article className="gm-entry gm-row" key={choice.id}>
      {species&&<PokemonSprite number={species.number} name={choice.name}/>}
      <div className="gm-grow"><strong>{choice.name}</strong><p>Lv. {choice.level} · {species?.types.join(' / ')}</p></div>
      <GameButton disabled={!canEdit||busy||current?.state.status!=='setup'} onClick={()=>void change({action:'register',side:1,selection:{kind:'species',speciesId:choice.id}})}>Add {choice.name}</GameButton>
     </article>;
    })}
    {(page>0||choices.length>(page+1)*12)&&<div className="gm-row"><GameButton variant="secondary" disabled={!page} onClick={()=>setPage(value=>value-1)}>Previous species</GameButton><GameButton variant="secondary" disabled={choices.length<=(page+1)*12} onClick={()=>setPage(value=>value+1)}>Next species</GameButton></div>}
   </>}
  </section>
  <section className="gm-panel"><h2>Opposing team</h2>
   {!row?<p>Choose an encounter to view or edit opponents.</p>:<>
    <p>{encounterTitle(row.kind)} · {current?.state.status==='setup'?'Preparing':current?'Preparation closed':'Opening preparation…'}</p>
    <GameLink href={savedBattleHref(campaignId,row.id)} variant="secondary">Open preparation and battlefield</GameLink>
    {current&&!opponents.length&&<p>No opponents registered.</p>}
    {opponents.map(actor=><article className="gm-entry gm-row" key={actor.id}>
     {registry&&<CombatantImage actor={actor} registry={registry}/>}<div className="gm-grow"><strong>{actor.name}</strong><p>Lv. {actor.level} · {actor.currentHP}/{actor.maximumHP} HP</p></div>
     <GameButton variant="secondary" disabled={!canEdit||busy||current?.state.status!=='setup'} onClick={()=>void change({action:'remove-setup',actorId:actor.id})}>Remove {actor.name}</GameButton>
    </article>)}
   </>}
   {error&&<p role="alert">{error} <GameButton variant="secondary" disabled={busy} onClick={()=>setRetry(value=>value+1)}>Refresh</GameButton></p>}
   {status&&<p role="status">{status}</p>}
  </section>
 </div>;
}
function CombatantImage({actor,registry}:{actor:EncounterState['combatants'][number];registry:GameDataRegistry}){
 const species=actor.kind==='pokemon'?registry.getSpecies(actor.pokemon.speciesId):undefined;
 return species?<PokemonSprite number={species.number} name={actor.name}/>:null;
}
