import Head from 'next/head';
import {useRouter} from 'next/router';
import {useCallback,useEffect,useRef,useState} from 'react';
import {FaCompass,FaMap,FaUsers,FaCheck,FaCrosshairs} from 'react-icons/fa';
import {requireSession} from '@/lib/require-session';
import {getCampaign,type CampaignEntry} from '@/lib/campaign-client';
import {request} from '@/lib/game-client';
import {adventureEntry,setupStage} from '@/lib/rpg-entry';
import {eligibleWorldPokemon,selectWorldParty} from '@/lib/world-roster';
import type {AdventureView} from '@/lib/adventure-view';
import type {CampaignRoster} from '@/components/campaign/CampaignTeamPreview';
import type {ProgressionView} from '@/services/progression-view';
import CampaignCharacter from '@/components/campaign/CampaignCharacter';
import AdventurePokemonLibrary from '@/components/campaign/AdventurePokemonLibrary';
import Invitations from '@/components/campaign/Invitations';
import {campaignInvitationBlock} from '@/lib/campaign-invite-policy';
import CreateEncounter from '@/components/campaign/CreateEncounter';
import {GameButton,GameLink,GameLoadingState,PokemonSprite} from '@/components/game/GameUI';
export const getServerSideProps=requireSession;
export default function SetupPage(){
 const router=useRouter();const id=typeof router.query.id==='string'?router.query.id:'';
 return <Setup key={id} id={id}/>;
}
function Setup({id}:{id:string}){
 const router=useRouter();
 const base='/campaigns/'+encodeURIComponent(id),api='/api'+base;
 const [entry,setEntry]=useState<CampaignEntry>(),[view,setView]=useState<AdventureView>(),[roster,setRoster]=useState<CampaignRoster|null>(null),[slots,setSlots]=useState<(string|null)[]|undefined>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState('');
 const pending=useRef(false),alive=useRef(false),failed=useRef<{segment:string;body:Record<string,unknown>}|null>(null);
 const reload=useCallback(async()=>{
  if(!id)return;
  const [e,v]=await Promise.all([getCampaign(id),request<AdventureView>(api+'/adventure')]);
  if(v.next.campaignId!==id)throw Error('Campaign scope mismatch.');
  const [r,p]=await Promise.all([e.membership.isPlayer?request<CampaignRoster|null>(api+'/character'):Promise.resolve(null),e.membership.isPlayer&&e.campaign.settings.progressionRevision?request<ProgressionView>(api+'/progression'):Promise.resolve(null)]);
  if(alive.current){setEntry(e);setView(v);setRoster(r);setSlots(p?p.team?.slots??[]:undefined);setSelected(old=>v.definitions.some(x=>x.id===old)?old:v.definitions[0]?.id??'');if(failed.current&&failed.current.body.expectedRevision!==v.next.revision)failed.current=null;}
 },[api,id]);
 useEffect(()=>{alive.current=true;reload().catch(e=>setError(e.message));return()=>{alive.current=false};},[reload]);
 async function send(segment:string,payload:Record<string,unknown>){
  if(pending.current||!view)return;pending.current=true;setBusy(true);setError('');
  const envelope=failed.current??{segment,body:{...payload,commandId:crypto.randomUUID(),expectedRevision:view.next.revision}};
  failed.current=envelope;
  try{await request(api+envelope.segment,'POST',envelope.body);failed.current=null;await reload();}
  catch(e){setError(e instanceof Error?e.message:'Action not confirmed.');try{await reload();}catch{}}
  finally{pending.current=false;setBusy(false);}
 }
 const members=eligibleWorldPokemon(roster,slots);
 const [chosen,setChosen]=useState<string[]>([]),[leader,setLeader]=useState(''),[partyNotice,setPartyNotice]=useState('');
 const memberKey=members.map(p=>p.id).join('|');
 useEffect(()=>{
   const eligible=memberKey?memberKey.split('|'):[];
   let ids=eligible.slice(0,6),lead=ids[0]??'';
   try{const saved=JSON.parse(sessionStorage.getItem('pokemondnd-world-party:'+id)??'null');if(saved&&Array.isArray(saved.ids)&&saved.ids.length>=1&&saved.ids.length<=6&&new Set(saved.ids).size===saved.ids.length&&saved.ids.every((key:string)=>eligible.includes(key))&&saved.ids.includes(saved.leader)){ids=saved.ids;lead=saved.leader;}}catch{}
   setChosen(ids);setLeader(lead);setPartyNotice('');
 },[memberKey,id]);
 function toggleParty(key:string){const ids=chosen.includes(key)?chosen.filter(x=>x!==key):chosen.length<6?[...chosen,key]:chosen;setChosen(ids);if(!ids.includes(leader))setLeader(ids[0]??'');setPartyNotice('');}
 function saveParty(){try{selectWorldParty(members,chosen,leader);sessionStorage.setItem('pokemondnd-world-party:'+id,JSON.stringify({ids:chosen,leader}));setPartyNotice('Exploration party selected for this browser session.');}catch(e){setPartyNotice(e instanceof Error?e.message:'Unable to save session party.');}}
 const stage=view?setupStage(view,members.length):'party';
 const hasSavedWorld=!!view?.world;
 useEffect(()=>{if(view&&hasSavedWorld&&router.isReady)void router.replace(adventureEntry(view,base)).catch(()=>setError('Unable to open the saved adventure.'));},[view,hasSavedWorld,router.isReady,base,router]);
 useEffect(()=>{if(entry&&view&&!view.world&&view.next.state==='draft'&&entry.campaign.playMode==='multiplayer'&&entry.campaign.experienceType==='adventure'&&router.isReady)void router.replace(base+'/lobby').catch(()=>setError('Unable to open multiplayer lobby.'));},[entry,view,router.isReady,base,router]);
 const quick=router.query.mode==='encounter'||entry?.campaign.experienceType==='encounter';
 const manager=!!view?.next.capabilities.manager;
 const canCreate=!!entry&&(manager||entry.membership.isPlayer&&entry.campaign.settings.allowPlayerEncounterCreation);
 return <div className="game-container prepare-page">
  <Head><title>Adventure setup | Pokemon DND</title></Head>
  <GameLink href="/campaigns" variant="secondary">Back to adventures</GameLink>
  <header className="rpg-heading"><small>READY FOR ADVENTURE</small><h1>{entry?.campaign.name??'Adventure setup'}</h1><p>Bring your Pokemon, choose your destination and play.</p></header>
  {error&&<section className="game-card" role="alert"><p>{error}</p><GameButton variant="secondary" disabled={busy} onClick={()=>void reload().catch(e=>setError(e.message))}>Refresh setup</GameButton>{failed.current&&<GameButton disabled={busy} onClick={()=>void send('',{})}>Retry same request</GameButton>}</section>}
  {!entry||!view?<GameLoadingState>Opening campaign setup.</GameLoadingState>:<>
    <ol className="rpg-steps"><li data-done="true"><FaCheck/> Mode</li><li data-done={members.length>0||!entry.membership.isPlayer}><FaUsers/> Party</li><li data-done={!!view.world}><FaMap/> World</li></ol>
    {entry.membership.isPlayer&&<AdventurePokemonLibrary roster={roster} eligible={members} chosen={chosen} leader={leader} onToggle={toggleParty} onLeader={id=>{setLeader(id);setPartyNotice('')}} trainer={<div className="prepare-trainer"><strong>Trainer</strong>{roster?<><p>{roster.character.name}</p><GameLink href={base+'/pokemon'} variant="secondary">Manage collection</GameLink></>:<CampaignCharacter id={id} policy={entry.campaign.settings.characterImportPolicy} progressionEnabled={!!entry.campaign.settings.progressionRevision} active={entry.campaign.status==='active'} roster={roster} rosterError={false} onRosterChange={r=>{setRoster(r);void reload().catch(e=>setError(e.message));}} onViewTeam={()=>void router.push(base+'/pokemon')}/>}</div>}/>}
    {entry.campaign.playMode==='multiplayer'&&(manager||entry.membership.isPlayer&&entry.campaign.settings.allowPlayerInvites)&&<details className="game-card rpg-stage"><summary>Invite players</summary><Invitations id={id} compact blocked={campaignInvitationBlock(entry.campaign)}/></details>}
    {entry.membership.isPlayer&&!members.length&&<section className="game-card rpg-stage"><p>Import a trainer with healthy Pokemon in the library. If you need to build a personal roster, open the collection.</p><GameLink href="/app" variant="secondary">Personal collection</GameLink></section>}
    {partyNotice&&<p role="status">{partyNotice}</p>}
    {stage==='world'&&!quick&&<section className="game-card rpg-stage"><h2>Choose your world</h2><div className="rpg-world-choice"><div><strong>Bellwater: Marsh Expedition</strong><p>Explore a pixel-art village, investigate the wild reeds and restore the signal lamp.</p></div></div>
      <GameButton disabled={busy||!!failed.current||view.definitions.some(d=>d.title==='Bellwater: Marsh Expedition')} onClick={()=>void send('/adventure/definitions',{template:'bellwater-world'})}>Add Bellwater adventure</GameButton>
      {!!view.definitions.length&&<><label>Published adventure<select className="game-field" value={selected} onChange={e=>setSelected(e.target.value)}>{view.definitions.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label><GameButton disabled={busy||!selected||!!failed.current||entry.membership.isPlayer&&(!chosen.length||!leader)} onClick={()=>{if(entry.membership.isPlayer){try{selectWorldParty(members,chosen,leader);sessionStorage.setItem("pokemondnd-world-party:"+id,JSON.stringify({ids:chosen,leader}));}catch(e){setError(String(e));return;}}void router.push(base+"/lobby?definition="+encodeURIComponent(selected));}}><FaCompass/> Review adventure</GameButton></>}
      <GameLink href={base+'/studio'} variant="secondary">Custom adventures and advanced settings</GameLink>
    </section>}
    {quick&&(stage==='world'||stage==='standard'&&view.next.state==='legacy')&&<section className="game-card rpg-stage"><h2><FaCrosshairs/> Quick encounter</h2><p>Open the existing battle preparation to choose your Pokemon, enemies and battlefield.</p><CreateEncounter campaignId={id} campaignActive={entry.campaign.status==='active'} canCreate={canCreate}/><GameLink href={base+'/encounters'} variant="secondary">Saved encounters</GameLink><GameLink href={base+'/studio'} variant="secondary">Set up a story adventure instead</GameLink></section>}
    {!manager&&stage==='standard'&&!quick&&view.next.state==='draft'&&<GameButton disabled={entry.membership.isPlayer&&(!chosen.length||!leader)} onClick={()=>{if(entry.membership.isPlayer){try{selectWorldParty(members,chosen,leader);sessionStorage.setItem("pokemondnd-world-party:"+id,JSON.stringify({ids:chosen,leader}));}catch(e){setError(String(e));return;}}void router.push(base+"/lobby");}}>Review adventure</GameButton>}
    {(stage==='resume'||stage==='standard')&&<section className="game-card rpg-stage"><h2>{view.world?.title??'Continue adventure'}</h2><p>{view.world?.scene??'Open the saved adventure or its setup.'}</p><GameLink href={adventureEntry(view,base,process.env.NODE_ENV==='development')}>{view.world?'Resume adventure':'Open adventure'}</GameLink></section>}
    <GameLink href={base} variant="secondary">Campaign headquarters and all settings</GameLink>
  </>}
 </div>;
}
