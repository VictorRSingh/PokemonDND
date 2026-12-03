import {useEffect,useState} from 'react';
import {listCampaigns,type CampaignEntry} from '@/lib/campaign-client';
import {request} from '@/lib/game-client';
import {eligibleWorldPokemon,selectWorldParty} from '@/lib/world-roster';
import type {PartyPokemon} from '@/lib/bellwater-preview';
import type {CampaignRoster} from './CampaignTeamPreview';
import type {ProgressionView} from '@/services/progression-view';
import styles from '@/styles/world-preview.module.css';

export default function WorldRosterPicker({onApply,onSample,onClose}:{onApply:(members:PartyPokemon[],name:string)=>void;onSample:()=>void;onClose:()=>void}){
 const [entries,setEntries]=useState<CampaignEntry[]>([]),[id,setId]=useState(''),[eligible,setEligible]=useState<PartyPokemon[]>([]),[ids,setIds]=useState<string[]>([]),[leader,setLeader]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{let active=true;listCampaigns().then(rows=>{if(active)setEntries(rows.filter(e=>e.membership.isPlayer&&e.membership.status==='active'&&e.campaign.status==='active'));}).catch(()=>{if(active)setError('Could not load your campaigns.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false};},[]);
 useEffect(()=>{if(!id)return;let active=true;setLoading(true);setError('');setEligible([]);setIds([]);setLeader('');
  const entry=entries.find(e=>e.campaign.id===id);if(!entry){setLoading(false);return;}
  const base='/api/campaigns/'+encodeURIComponent(id);
  Promise.all([request<CampaignRoster|null>(base+'/character'),entry.campaign.settings.progressionRevision?request<ProgressionView>(base+'/progression'):Promise.resolve(null)]).then(([roster,progression])=>{
   if(!active)return;const rows=eligibleWorldPokemon(roster,progression?progression.team?.slots??[]:undefined);setEligible(rows);setIds(rows.slice(0,6).map(p=>p.id));setLeader(rows[0]?.id??'');
  }).catch(()=>{if(active)setError('Could not load this campaign roster. Check the campaign database and access.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false};
 },[id,entries]);
 function toggle(p:PartyPokemon){const next=ids.includes(p.id)?ids.filter(x=>x!==p.id):ids.length<6?[...ids,p.id]:ids;setIds(next);if(!next.includes(leader))setLeader(next[0]??'');}
 return <section className={styles.rosterPicker} aria-label="Choose campaign party"><h2>Use your saved Pokemon</h2><p>Read-only preview. Selection here does not change your saved travelling team or HP.</p>
 <label>Campaign<select value={id} onChange={e=>{setId(e.target.value);setEligible([]);setIds([]);setLeader('');}}><option value="">Choose a campaign</option>{entries.map(e=><option key={e.campaign.id} value={e.campaign.id}>{e.campaign.name}</option>)}</select></label>
 {loading&&<p role="status">Loading...</p>}{error&&<p role="alert">{error}</p>}
 {!loading&&!error&&!entries.length&&<p>No active player campaigns available.</p>}
 {!!id&&!loading&&!eligible.length&&!error&&<p>No eligible healthy Pokemon. Set up your campaign collection or travelling team first.</p>}
 {eligible.length>0&&<><p>{ids.length}/6 selected</p><div className={styles.rosterList}>{eligible.map(p=><label key={p.id}><input type="checkbox" checked={ids.includes(p.id)} disabled={!ids.includes(p.id)&&ids.length>=6} onChange={()=>toggle(p)}/>{p.name} - HP {p.hp}/{p.max}</label>)}</div><label>Playable leader<select value={leader} onChange={e=>setLeader(e.target.value)}>{eligible.filter(p=>ids.includes(p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></>}
 <div className={styles.pickerActions}><button disabled={loading||!leader||!ids.length} onClick={()=>onApply(selectWorldParty(eligible,ids,leader),entries.find(e=>e.campaign.id===id)?.campaign.name??'Campaign')}>Explore with party</button><button onClick={onSample}>Use sample party</button><button onClick={onClose}>Cancel</button></div></section>;
}
