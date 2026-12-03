import { useCallback,useEffect,useState } from 'react';
import { GameButton,GameLink } from '@/components/game/GameUI';
import { request } from '@/lib/game-client';
import { progressionPolicyInput } from '@/engine/core/progression-policy';
import type { ProgressionView } from '@/services/progression-view';

function useProgression(id:string,enabled=true) {
  const path='/api/campaigns/'+encodeURIComponent(id)+'/progression';
  const [view,setView]=useState<ProgressionView>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const refresh=useCallback(async()=>setView(await request<ProgressionView>(path)),[path]);
  useEffect(()=>{
    if (!enabled) return;
    void refresh().catch(()=>setError('Campaign progression could not be loaded.'));
  },[enabled,refresh]);
  async function write(payload:Record<string,unknown>) {
    setBusy(true);
    setError('');
    try {await request(path,'POST',payload);await refresh();return true;}
    catch (failure){
      setError(failure instanceof Error?failure.message:'Unable to save campaign progression.');
      await refresh().catch(()=>{});
      return false;
    }finally {setBusy(false);}
  }
  return {view,error,busy,write,refresh};
}

export function ImportRequests({id,manager=false}:{id:string;manager?:boolean}) {
  const {view,error,busy,write,refresh}=useProgression(id);
  const recorded=view?.imports.filter(entry=>manager?entry.status==='pending':entry.own).slice(0,manager?30:1)??[];
  return <div className="space-y-2">
    {manager&&<h3>Trainer import requests</h3>}
    {manager&&!recorded.length&&<p>No trainer imports awaiting review.</p>}
    {recorded.map(entry=><div key={entry.id}>
      <p>{entry.character_name} · {entry.collection_count} Pokémon · {entry.status}</p>
      {entry.status==='pending'&&view?.active&&<div className="campaign-trainer-options">
        {manager&&view.canReviewImports&&<><GameButton disabled={busy} onClick={()=>void write({kind:'approve-import',requestId:entry.id})}>Approve import</GameButton>
          <GameButton disabled={busy} variant="secondary" onClick={()=>void write({kind:'decline-import',requestId:entry.id})}>Decline</GameButton></>}
        {!manager&&entry.own&&<GameButton disabled={busy} variant="secondary" onClick={()=>void write({kind:'withdraw-import',requestId:entry.id})}>Withdraw</GameButton>}
      </div>}
      {!manager&&entry.status==='accepted'&&<p>Refresh My Trainer to open your campaign copy.</p>}
    </div>)}
    {error&&<p role="alert">{error}</p>}
    <GameButton variant="secondary" disabled={busy} onClick={()=>void refresh().catch(()=>{})}>Refresh requests</GameButton>
  </div>;
}

export function ProgressionPolicyPanel({id}:{id:string}) {
  const [open,setOpen]=useState(false);
  const {view,error,busy,write}=useProgression(id,open);
  const [draft,setDraft]=useState(()=>progressionPolicyInput.parse({}));
  const [starters,setStarters]=useState('');
  const [allowed,setAllowed]=useState('');
  const [saved,setSaved]=useState(false);
  useEffect(()=>{
    if (!view) return;
    const settings=view.policy?.settings??progressionPolicyInput.parse({});
    setDraft(settings);
    setStarters(settings.starters.join(', '));
    setAllowed(settings.restrictedImport?.allowedSpecies.join(', ')??'');
  },[view]);
  const parseIds=(text:string)=>text.split(',').map(key=>key.trim().toLowerCase()).filter(Boolean);
  return <details className="campaign-panel" onToggle={event=>setOpen(event.currentTarget.open)}><summary>Ownership and progression</summary>
    {open&&<>
      {view&&!view.schemaReady&&<p role="status">Progression database migration is required before enabling persistent health and travelling teams.</p>}
      {view?.canManagePolicy&&view.schemaReady&&<form className="game-form" onSubmit={event=>{
        event.preventDefault();
        const restrictedImport=view.importPolicy==='restricted'||draft.restrictedImport
          ?{...(draft.restrictedImport??{maximumLevel:20,maximumPokemon:6}),allowedSpecies:parseIds(allowed)}:null;
        void write({kind:'policy',expectedRevision:view.policy?.revision??0,
          settings:{...draft,starters:parseIds(starters),restrictedImport}}).then(setSaved);
      }}>
        <p>{view.policy?'Policy revision '+view.policy.revision:'Enable at a safe point after finishing any active battle or adventure.'}</p>
        <label>Available starter species IDs<input className="game-field" value={starters} onChange={event=>setStarters(event.target.value)} placeholder="bulbasaur, charmander, squirtle"/></label>
        {view.importPolicy==='restricted'&&<>
          <label>Permitted import species IDs<input className="game-field" value={allowed} onChange={event=>setAllowed(event.target.value)}/></label>
          <label>Maximum import level<input className="game-field" type="number" min={1} max={20} value={draft.restrictedImport?.maximumLevel??20}
            onChange={event=>setDraft({...draft,restrictedImport:{allowedSpecies:[],maximumPokemon:draft.restrictedImport?.maximumPokemon??6,maximumLevel:Number(event.target.value)}})}/></label>
          <label>Maximum imported Pokémon<input className="game-field" type="number" min={1} max={100} value={draft.restrictedImport?.maximumPokemon??6}
            onChange={event=>setDraft({...draft,restrictedImport:{allowedSpecies:[],maximumLevel:draft.restrictedImport?.maximumLevel??20,maximumPokemon:Number(event.target.value)}})}/></label>
        </>}
        <label>HP growth<select className="game-field" value={draft.hpGrowth} onChange={event=>{
          const growth=progressionPolicyInput.shape.hpGrowth.safeParse(event.target.value);
          if (growth.success) setDraft({...draft,hpGrowth:growth.data});
        }}><option value="average">Fixed average</option><option value="roll">Digital roll</option><option value="maximum">Maximum</option></select></label>
        <label><input type="checkbox" checked={draft.persistentResources.hp} onChange={event=>setDraft({...draft,persistentResources:{...draft.persistentResources,hp:event.target.checked}})}/> Carry battle HP and fainting into later encounters</label>
        <p>HP persistence is optional. Enable only if you are ready to manage injured Pokemon; Bellwater centre recovery is available in automated solo adventures at Reed Landing. Capture is available separately. Automated solo battle XP uses the verified handbook table. Full PP/status persistence and trainer XP are pending.</p>
        <label>Reserve XP percent<input className="game-field" type="number" min={0} max={100} step=".01" value={draft.reserveXpBasisPoints/100}
          onChange={event=>setDraft({...draft,reserveXpBasisPoints:Math.round(Number(event.target.value)*100)})}/></label>
        <label>Capture XP percent<input className="game-field" type="number" min={0} max={100} step=".01" value={draft.captureXpBasisPoints/100} onChange={event=>setDraft({...draft,captureXpBasisPoints:Math.round(Number(event.target.value)*100)})}/></label>
        <label><input type="checkbox" checked={draft.repeatAdventureRewards}
          onChange={event=>setDraft({...draft,repeatAdventureRewards:event.target.checked})}/> Allow explicitly authored repeat adventure rewards</label>
        <GameButton type="submit" disabled={busy||!view.active}>{view.policy?'Save progression policy':'Enable progression and travelling teams'}</GameButton>
        {saved&&<p role="status">Progression policy saved.</p>}
      </form>}
      {error&&<p role="alert">{error}</p>}
      {view?.policy&&view.canReviewImports&&<ImportRequests id={id} manager/>}
    </>}
  </details>;
}

export function TravellingTeamPanel({id,onCollectionChanged}:{id:string;onCollectionChanged?:()=>void}) {
  const {view,error,busy,write}=useProgression(id);
  const [slots,setSlots]=useState<(string|null)[]>([]);
  const [starter,setStarter]=useState('');
  const [saved,setSaved]=useState(false);
  useEffect(()=>{if (view?.team) setSlots(view.team.slots);},[view]);
  if (!view?.policy || !view.team || !view.trainer) return error?<p role="alert">{error}</p>:null;
  const team=view.team;
  return <section className="campaign-panel">
    <h2>Travelling team</h2>
    <p>Choose up to six of your campaign Pokémon. Unselected Pokémon stay in your owned collection.</p>
    {!view.trainer.imported&&!view.collection.length&&view.policy.settings.starters.length>0&&<div className="game-form">
      <label>Starter Pokémon<select className="game-field" value={starter} onChange={event=>setStarter(event.target.value)}>
        <option value="">Choose a starter</option>
        {view.policy.settings.starters.map(key=><option key={key} value={key}>{key.replace(/-/g,' ')}</option>)}
      </select></label>
      <GameButton disabled={busy||!view.active||!starter} onClick={()=>void write({kind:'starter',speciesId:starter})
        .then(ok=>{if (ok) onCollectionChanged?.();})}>Claim starter</GameButton>
    </div>}
    <form className="game-form" onSubmit={event=>{
      event.preventDefault();
      void write({kind:'team',expectedRevision:team.revision,slots}).then(setSaved);
    }}>
      {slots.map((slot,index)=><label key={index}>Slot {index+1}<select className="game-field" value={slot??''}
        disabled={!view.active||busy} onChange={event=>{
          setSaved(false);
          setSlots(current=>current.map((value,i)=>i===index?event.target.value||null:value));
        }}>
        <option value="">Empty</option>
        {view.collection.map(pokemon=><option key={pokemon.id} value={pokemon.id}
          disabled={slot!==pokemon.id&&slots.includes(pokemon.id)}>{pokemon.nickname||pokemon.name}</option>)}
      </select></label>)}
      <GameButton type="submit" disabled={busy||!view.active||slots.length!==6}>Save travelling team</GameButton>
    </form>
    {saved&&<p role="status">Travelling team saved.</p>}
    {error&&<p role="alert">{error}</p>}
    <h3>Stored collection</h3>
    <ul>{view.collection.filter(pokemon=>!team.slots.includes(pokemon.id)).map(pokemon=><li key={pokemon.id}>
      <GameLink variant="secondary" href={`/campaigns/${encodeURIComponent(id)}/pokemon?pokemon=${pokemon.id}`}>{pokemon.nickname||pokemon.name}</GameLink>
    </li>)}</ul>
    {view.collection.every(pokemon=>team.slots.includes(pokemon.id))&&<p>No Pokémon in storage.</p>}
  </section>;
}
