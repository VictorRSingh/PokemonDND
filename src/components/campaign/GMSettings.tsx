import {useEffect,useRef,useState} from 'react';
import {GameButton,GameLink} from '@/components/game/GameUI';
import {modeLabel} from '@/lib/campaign-client';
import {effectiveDifficulty} from '@/engine/core/battle-preferences';
import {request} from '@/lib/game-client';
import type {GMOverview,GMEncounter} from '@/lib/gm-center';
import {encounterTitle} from '@/lib/battle-results';

const modes=['automated','human','assisted'] as const;
const difficulties=['easy','normal','hard'] as const;
export default function GMSettings({campaignId,data,preparations,onChange}:{campaignId:string;data:GMOverview;preparations:GMEncounter[];onChange:()=>Promise<void>}){
 const base='/campaigns/'+encodeURIComponent(campaignId);
 const [mode,setMode]=useState(data.dmMode);
 const [difficulty,setDifficulty]=useState(data.difficulty);
 const [entry,setEntry]=useState('');
 const [override,setOverride]=useState<GMEncounter['difficultyOverride']>('campaign');
 const [error,setError]=useState('');
 const [status,setStatus]=useState('');
 const [busy,setBusy]=useState(false);
 const pending=useRef(false);
 const target=preparations.find(row=>row.id===entry);
 const locked=busy||!data.owner||data.counts.ongoing>0;
 useEffect(()=>{setMode(data.dmMode);setDifficulty(data.difficulty);},[data.dmMode,data.difficulty]);
 useEffect(()=>setOverride(target?.difficultyOverride??'campaign'),[target?.id,target?.difficultyOverride]);
 async function save(path:string,method:string,body:unknown){
  if(pending.current)return;
  pending.current=true;setBusy(true);setStatus('');setError('');
  try{await request('/api'+path,method,body);setStatus('Settings saved.');await onChange();}
  catch(error){setError(error instanceof Error?error.message:'Settings could not be saved.');void onChange().catch(()=>{});}
  finally{pending.current=false;setBusy(false);}
 }
 return <div className="gm-grid gm-two">
  <section className="gm-panel"><h2>Campaign settings</h2>
   {!data.owner&&<p>Campaign settings require the owner.</p>}
   {data.counts.ongoing>0&&<p>End ongoing battles before changing DM mode or campaign difficulty.</p>}
   <div className="gm-row" role="group" aria-label="DM mode">{modes.map(value=><GameButton key={value} variant={mode===value?'primary':'secondary'} aria-pressed={mode===value}
    disabled={locked||value!=='automated'&&data.playMode==='solo'||value==='automated'&&(!data.ownerPlays||data.importPolicy==='dm_approval')}
    onClick={()=>setMode(value)}>{modeLabel(value)}</GameButton>)}</div>
   <p>{mode==='assisted'?'Assisted mode uses the existing human GM controls.':mode==='automated'?'Automated opponents use the tactical engine.':'Authorized GMs control opponent turns.'}</p>
   {data.playMode==='solo'&&<p>Solo campaigns use Automated DM.</p>}
   {data.owner&&(!data.ownerPlays||data.importPolicy==='dm_approval')&&<p>Automated mode requires a playing owner and an import policy without DM approval.</p>}
   <label>Campaign difficulty <select value={difficulty} disabled={locked} onChange={event=>setDifficulty(event.target.value as typeof difficulty)}>
    {[...difficulties,...(data.difficulty==='custom'?['custom' as const]:[])].map(value=><option key={value}>{value}</option>)}
   </select></label>
   {data.difficulty==='custom'&&<p>Custom currently uses Normal difficulty in the combat engine.</p>}
   <GameButton disabled={locked||mode===data.dmMode&&difficulty===data.difficulty} onClick={()=>void save(base,'PATCH',{dmMode:mode,settings:{difficulty}})}>Save campaign settings</GameButton>
   <GameLink href={base+'?panel=tools'} variant="secondary">Campaign administration and invitations</GameLink>
  </section>
  <section className="gm-panel"><h2>Encounter difficulty</h2>
   <p>Set an override for an exact preparation. Use the live HUD for supported live controls.</p>
   <label>Preparation <select value={target?.id??''} disabled={busy} onChange={event=>setEntry(event.target.value)}>
    <option value="">Choose a preparation</option>{preparations.map(row=><option key={row.id} value={row.id}>{encounterTitle(row.kind)} · #{row.id.slice(-8)}</option>)}
   </select></label>
   {target&&<><p>Saved override · {target.difficultyOverride==='campaign'?'Inherits campaign':target.difficultyOverride} · Effective {effectiveDifficulty(data.difficulty,target.difficultyOverride)}</p>
    <label>Difficulty override <select disabled={busy||!data.campaignActive} value={override} onChange={event=>setOverride(event.target.value as typeof override)}>
      <option value="campaign">Use campaign difficulty</option>{difficulties.map(value=><option key={value}>{value}</option>)}
    </select></label>
    <GameButton disabled={busy||!data.campaignActive||!target.canManage||target.difficultyOverride===override} onClick={()=>void save(base+'/encounters/'+target.id,'POST',{expectedVersion:target.version,command:{action:'configure',difficulty:override}})}>Save encounter override</GameButton>
   </>}
   {error&&<p role="alert">{error}</p>}{(busy||status)&&<p role="status">{busy?'Saving…':status}</p>}
  </section>
 </div>;
}
