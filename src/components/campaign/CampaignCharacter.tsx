import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FaDownload, FaUserPlus } from 'react-icons/fa';
import type { CampaignSettings } from '@/db/schema/campaigns';
import { GameButton, GameLink } from '@/components/game/GameUI';
import { request } from '@/lib/game-client';
import {ImportRequests} from './CampaignProgression';
import type { ProgressionView } from '@/services/progression-view';
import type { CampaignRoster } from './CampaignTeamPreview';

type Personal = { id: string; name: string };
type Mode = 'new' | 'import';
const importLimits = {
  fresh_start: 'This campaign requires a fresh trainer.',
  restricted: 'This campaign does not allow personal trainer imports.',
  dm_approval: 'This campaign requires DM approval. Import approval is not available yet.',
};

export default function CampaignCharacter({ id, policy, active, roster, rosterError, onRosterChange, onViewTeam, progressionEnabled }: {
  id: string;
  policy: CampaignSettings['characterImportPolicy'];
  active: boolean;
  progressionEnabled?: boolean;
  roster?: CampaignRoster | null;
  rosterError: boolean;
  onRosterChange: (value: CampaignRoster) => void;
  onViewTeam: () => void;
}) {
  const [mode, setMode] = useState<Mode>();
  const [personal, setPersonal] = useState<Personal[]>();
  const [personalError, setPersonalError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<{ id: string; count: number | null }>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [starters,setStarters] = useState<readonly string[]>([]);
  const [starter,setStarter] = useState('');
  const [pendingImport,setPendingImport] = useState<string>();
  const [starterBusy,setStarterBusy] = useState(false);
  const canImport = policy === 'unrestricted' || !!progressionEnabled && policy !== 'fresh_start';
  useEffect(()=>{
    if (!progressionEnabled) return;
    let live=true;
    void request<ProgressionView>(`/api/campaigns/${encodeURIComponent(id)}/progression`).then(result=>{
      if(live)setStarters(result.policy?.settings.starters??[]);
    }).catch(()=>{});
    return ()=>{live=false;};
  },[id,progressionEnabled]);

  useEffect(() => {
    if (mode !== 'import' || !canImport || !active || roster !== null) return;
    let live = true;
    setPersonalError(false);
    request<Personal[]>('/api/characters').then(rows => {
      if (live) setPersonal(rows);
    }).catch(() => { if (live) setPersonalError(true); });
    return () => { live = false; };
  }, [mode, canImport, active, roster, retry]);

  useEffect(() => {
    if (mode !== 'import' || !canImport || !source || roster !== null) return;
    let live = true;
    request<unknown[]>(`/api/characters/${encodeURIComponent(source)}/pokemon`).then(rows => {
      if (live) setPreview({ id: source, count: rows.length });
    }).catch(() => { if (live) setPreview({ id: source, count: null }); });
    return () => { live = false; };
  }, [mode, canImport, source, roster]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !active || roster !== null || !mode) return;
    if (mode === 'new' ? !name.trim() : !canImport || !source) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const body = mode === 'new' ? { mode, name: name.trim(),...(starter&&{starter}) } : { mode, sourceCharacterId: source };
      const result=await request<CampaignRoster|{pendingImport:{id:string}}>(`/api/campaigns/${encodeURIComponent(id)}/character`,'POST',body);
      if ('pendingImport' in result) setPendingImport(result.pendingImport.id);
      else onRosterChange(result);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to save your trainer.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function claimStarter() {
    if(!starter||starterBusy||!progressionEnabled)return;
    setStarterBusy(true);setError('');
    try{
      await request(`/api/campaigns/${encodeURIComponent(id)}/progression`,'POST',{kind:'starter',speciesId:starter});
      const updated=await request<CampaignRoster>(`/api/campaigns/${encodeURIComponent(id)}/character`);
      if(!updated)throw new Error('Campaign trainer could not be reloaded.');
      onRosterChange(updated);
    }catch(failure){setError(failure instanceof Error?failure.message:'Unable to claim the campaign starter.');}
    finally{setStarterBusy(false);}
  }

  if (rosterError) return <p role="alert">Your trainer could not be loaded. Close this dialog and try refreshing headquarters.</p>;
  if (roster === undefined) return <p role="status">Loading your trainer…</p>;
  if (roster) return <>
    <h3>{roster.character.name}</h3>
    <p>Your campaign trainer and Pokémon are separate from your personal collection.</p>
    {roster.pokemon.length ? <GameButton variant="secondary" onClick={onViewTeam}>Return to your team</GameButton>
      : <><p>Your campaign collection is empty.</p>{progressionEnabled&&<GameButton variant="secondary" onClick={onViewTeam}>Open travelling team</GameButton>}{progressionEnabled&&starters.length>0&&<div className="game-form"><p>Choose one starter offered by this campaign. The campaign policy validates the choice and allows one claim for a fresh, empty trainer.</p><label>Campaign starter<select className="game-field" value={starter} onChange={event=>setStarter(event.target.value)}><option value="">Choose an offered starter</option>{starters.map(key=><option key={key} value={key}>{key.replace(/-/g,' ')}</option>)}</select></label><GameButton disabled={starterBusy||!starter} onClick={()=>void claimStarter()}>{starterBusy?'Claiming…':'Add campaign starter'}</GameButton>{error&&<p role="alert">{error}</p>}</div>}</>}
  </>;
  if (!active) return <p>Trainer setup is available while the campaign is ongoing.</p>;

  return <>
    <p>Choose how to join the campaign. Imported trainers and Pokémon are independent copies of your personal records.</p>
    <div className="campaign-trainer-options">
      <GameButton variant={mode === 'new' ? 'primary' : 'secondary'} disabled={busy} aria-pressed={mode === 'new'}
        onClick={() => { setMode('new'); setError(''); }}><FaUserPlus aria-hidden="true" />Create a Trainer</GameButton>
      <GameButton variant={mode === 'import' ? 'primary' : 'secondary'} disabled={busy} aria-pressed={mode === 'import'}
        onClick={() => { setMode('import'); setError(''); }}><FaDownload aria-hidden="true" />Import a Trainer</GameButton>
    </div>
    {mode !== 'new' && !canImport && <p>{importLimits[policy]}</p>}
    {mode === 'import' && progressionEnabled && policy === 'dm_approval' && <ImportRequests key={pendingImport} id={id}/>}
    {mode === 'new' && <form className="game-form" onSubmit={submit}>
      <p id="fresh-trainer-warning" className="campaign-trainer-warning">{starters.length
        ?'Choose one of the starters offered by the campaign owner.'
        :'A fresh trainer starts without Pokémon when no starter is selected.'}</p>
      {!!starters.length&&<label>Starter Pokémon<select className="game-field" value={starter} onChange={event=>setStarter(event.target.value)}>
        <option value="">Choose later</option>
        {starters.map(key=><option key={key} value={key}>{key.replace(/-/g,' ')}</option>)}
      </select></label>}
      <label>Trainer name<input className="game-field" aria-describedby="fresh-trainer-warning" required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
      <GameButton type="submit" disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create Trainer'}</GameButton>
    </form>}
    {mode === 'import' && canImport && (personalError ? <><p role="alert">Your personal trainers could not be loaded.</p><GameButton variant="secondary" onClick={() => setRetry(value => value + 1)}>Try again</GameButton></>
      : !personal ? <p role="status">Loading personal trainers…</p>
      : !personal.length ? <><p>Create a personal trainer and add Pokémon before importing.</p><GameLink href="/app" variant="secondary">Open personal trainers</GameLink></>
      : <form className="game-form" onSubmit={submit}>
        <label>Personal trainer<select className="game-field" required value={source} onChange={event => setSource(event.target.value)}>
          <option value="">Choose a personal trainer</option>
          {personal.map(trainer => <option key={trainer.id} value={trainer.id}>{trainer.name}</option>)}
        </select></label>
        {source && <p role="status">{preview?.id === source
          ? preview.count === null ? 'Team preview unavailable.' : `${preview.count} Pokémon will be copied.`
          : 'Checking the selected trainer…'}</p>}
        <GameButton type="submit" disabled={busy || !source}>{busy ? 'Importing…' : policy==='dm_approval'?'Request GM approval':'Import Trainer and Pokémon'}</GameButton>
      </form>)}
    {error && <p role="alert" className="game-error">{error}</p>}
  </>;
}
