import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {request} from '@/lib/game-client';
import {getCampaign} from '@/lib/campaign-client';
import {eligibleWorldPokemon,selectWorldParty} from '@/lib/world-roster';
import type {CampaignRoster} from './CampaignTeamPreview';
import type {ProgressionView} from '@/services/progression-view';
import type {AdventureView} from '@/lib/adventure-view';
import type {AdventureLobby} from '@/lib/adventure-lobby';
import type {AdventureCommand} from '@/lib/adventure-input';
import {supportsLiveWorld,liveEncounterCommand,type WorldPresence} from '@/lib/bellwater-live';
import {PRESENCE_POLL_MS} from '@/lib/bellwater-motion';
import WorldEncounterModal from './WorldEncounterModal';
import type {ShopItem,MedicineId} from '@/engine/core/shop-items';
import WorldBagModal from './WorldBagModal';
import WorldRecoveryModal from './WorldRecoveryModal';
import WorldCompletionModal from './WorldCompletionModal';
import type {ArenaProps} from './BattleArena';
import type {PartyPokemon,Direction} from '@/lib/bellwater-preview';
import type {SpriteAsset,SheetAsset} from '@/lib/bellwater-motion';
import BellwaterPreview from './BellwaterPreview';
import styles from '@/styles/world-preview.module.css';
import type {ActivityMessage} from '../game/RPGActivityPanel';
import RPGActivityPanel from '../game/RPGActivityPanel';

export default function BellwaterLiveSession({id,sprites,npcs}:{id:string;sprites:SpriteAsset[];npcs:Record<number,SheetAsset|null>}){
 const base='/campaigns/'+encodeURIComponent(id),endpoint='/api'+base;
 const [view,setView]=useState<AdventureView>(),[members,setMembers]=useState<PartyPokemon[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState<AdventureCommand|null>(null);
 const [presence,setPresence]=useState<WorldPresence|null>(null),presenceRef=useRef<WorldPresence|null>(null);
 const presenceMutation=useRef(false),presenceEpoch=useRef(0);const selectedPokemonRef=useRef<string|undefined>(undefined);selectedPokemonRef.current=members[0]?.id;
 const [canHeal,setCanHeal]=useState(false),[bagOpen,setBagOpen]=useState(false),[shopOpen,setShopOpen]=useState(false);
 const menu=useRef<HTMLDetailsElement>(null);

 const [arena,setArena]=useState<ArenaProps|null>(null),[savedParty,setSavedParty]=useState<PartyPokemon[]>([]),[recoveryAllowed,setRecoveryAllowed]=useState(false);
 const lock=useRef(false),alive=useRef(false);
 const refresh=useCallback(async()=>{
   const [next,entry]=await Promise.all([request<AdventureView>(endpoint+'/adventure'),getCampaign(id)]);
   if(next.next.campaignId!==id)throw Error('Unexpected campaign scope.');
   let party:PartyPokemon[]=[],selectedParty:PartyPokemon[]=[],battleArena:ArenaProps|null=null;
   if(supportsLiveWorld(next)){
     const playerWorld=entry.membership.isPlayer;
     const [roster,progression]=playerWorld?await Promise.all([request<CampaignRoster|null>(endpoint+'/character'),entry.campaign.settings.progressionRevision?request<ProgressionView>(endpoint+'/progression'):Promise.resolve(null)]):[null,null];
     const recoverable=!!progression?.policy?.settings.persistentResources.hp&&progression.policy.settings.permanentDeath==='disabled';
     if(alive.current){setRecoveryAllowed(recoverable);setCanHeal(recoverable&&next.world?.location==='landing'&&['scene','exploration'].includes(next.next.state));}
     const eligible=eligibleWorldPokemon(roster,progression?progression.team?.slots??[]:undefined);party=eligible.slice(0,6);
     const lobby=await request<AdventureLobby>(endpoint+'/lobby');
     const confirmed=lobby.players.find(p=>p.own)?.confirmedSelection;
     const savedRoster=eligibleWorldPokemon(roster,progression?progression.team?.slots??[]:undefined,true);
     const savedIds=confirmed?[confirmed.leader,...confirmed.ids.filter(p=>p!==confirmed.leader)]:savedRoster.map(p=>p.id);
     selectedParty=savedIds.flatMap(id=>savedRoster.filter(p=>p.id===id)).slice(0,6);
     if(confirmed){const ids=confirmed.ids.filter(id=>eligible.some(p=>p.id===id));party=ids.length?selectWorldParty(eligible,ids,ids.includes(confirmed.leader)?confirmed.leader:ids[0]):[];}
     else try{const saved=JSON.parse(sessionStorage.getItem('pokemondnd-world-party:'+id)??'null');if(saved&&Array.isArray(saved.ids)&&typeof saved.leader==='string'){party=selectWorldParty(eligible,saved.ids,saved.leader);}}catch{/* No lobby selection: use the eligible server roster. */}
     battleArena={campaignId:id,campaignActive:entry.campaign.status==='active',memberId:entry.membership.id,manager:next.next.capabilities.manager,player:entry.membership.isPlayer,multiplayer:entry.campaign.playMode==='multiplayer',campaignName:entry.campaign.name,dmMode:entry.campaign.dmMode,campaignDifficulty:entry.campaign.settings.difficulty,roster:roster?party.flatMap(p=>{const row=roster.pokemon.find(x=>x.id===p.id);return row?[{...row,trainerId:roster.character.id,trainerName:roster.character.name}]:[]}):[]};
   }
   if(alive.current){setArena(battleArena);setSavedParty(selectedParty);setView(old=>!old||next.next.revision>=old.next.revision?next:old);setMembers(party);setRetry(old=>old&&old.expectedRevision===next.next.revision?old:null);}
 },[endpoint,id]);
 const reload=useCallback(async()=>{
   if(lock.current)return;lock.current=true;setBusy(true);setError('');
   try{await refresh();}catch(e){if(alive.current)setError(e instanceof Error?e.message:'Unable to load adventure.');}
   finally{lock.current=false;if(alive.current)setBusy(false);}
 },[refresh]);
 useEffect(()=>{alive.current=true;void reload();return()=>{alive.current=false};},[reload]);
 const send=useCallback(async(command:AdventureCommand)=>{
   if(lock.current||!alive.current)return;
   lock.current=true;setBusy(true);setError('');setRetry(null);
   try{await request(endpoint+'/adventure/commands','POST',command);await refresh();}
   catch(e){if(alive.current){setError(e instanceof Error?e.message:'Action could not be confirmed.');setRetry(command);}try{await refresh();}catch{/* Keep the last confirmed view. */}}
   finally{lock.current=false;if(alive.current)setBusy(false);}
 },[endpoint,refresh]);
 const buy=async(item:ShopItem,quantity:number)=>{if(view?.world&&!busy&&!retry)await send({commandId:crypto.randomUUID(),expectedRevision:view.next.revision,command:{kind:'shop-buy',visitId:view.world.visitId,item,quantity}});};
 const sell=async(item:ShopItem,quantity:number)=>{if(view?.world&&!busy&&!retry)await send({commandId:crypto.randomUUID(),expectedRevision:view.next.revision,command:{kind:'shop-sell',visitId:view.world.visitId,item,quantity}});};
 const useMedicine=async(item:MedicineId,pokemonId:string)=>{if(view?.world&&!busy&&!retry)await send({commandId:crypto.randomUUID(),expectedRevision:view.next.revision,command:{kind:'medicine-use',visitId:view.world.visitId,item,pokemonId}});};
 const heal=()=>{if(view?.world&&canHeal&&!busy)void send({commandId:crypto.randomUUID(),expectedRevision:view.next.revision,command:{kind:'heal-party',visitId:view.world.visitId}});};
 const encounter=(kind:'prepare'|'settle'|'decline')=>{if(view&&!busy){try{void send(liveEncounterCommand(view,crypto.randomUUID(),kind));}catch(e){setError(String(e));}}};
 const modal=!!view?.next.encounter&&['discovered','preparation','readiness','battle','battle-paused','results','recovery'].includes(view.next.state);
  const supported=!!view&&supportsLiveWorld(view);
 const viewRef=useRef(view);viewRef.current=view;
 useEffect(()=>{
   if(!view||view.campaign.playMode!=='multiplayer')return;
   if(!supported)return;
   let cancelled=false,polling=false;
   const poll=async()=>{
     if(cancelled||polling||lock.current||document.hidden)return;
     polling=true;
     try{const next=await request<AdventureView>(endpoint+'/adventure');const current=viewRef.current;
       if(!cancelled&&!lock.current&&current&&(next.next.revision>current.next.revision||next.next.state!==current.next.state||next.world?.visitId!==current.world?.visitId))await reload();
     }catch{/* Keep the last confirmed view. */}finally{polling=false;}
   };
   const timer=window.setInterval(()=>void poll(),1000);
   return()=>{cancelled=true;window.clearInterval(timer);};
 },[supported,view?.campaign.playMode,endpoint,base,reload,view?.next.state]);
 const multiplayer=!!view&&view.campaign.playMode==='multiplayer';
 const multiplayerPlayer=multiplayer&&!!view?.next.capabilities.player;
 const presenceScope=view?.world?view.world.runId+':'+view.world.visitId:'';const presenceScopeRef=useRef(presenceScope);presenceScopeRef.current=presenceScope;
 const completed=!!view?.world&&view.world.status==='completed'&&view.next.state==='completed';
 const completionOpen=completed&&!modal&&!bagOpen;
 const recoveryOpen=supported&&!members.length&&!modal&&!completed&&!bagOpen;
 useEffect(()=>{if(modal||!supported)setBagOpen(false);},[modal,supported]);
 const refreshPresence=useCallback(async()=>{
   const pokemonId=members[0]?.id;const next=await request<WorldPresence>(endpoint+'/world-presence'+(pokemonId?'?pokemonId='+encodeURIComponent(pokemonId):''));
   if(alive.current){presenceRef.current=next;setPresence(next);}return next;
 },[endpoint,members]);
 useEffect(()=>{
   if(!supported||!multiplayerPlayer||!view?.world)return;
   let cancelled=false;const scopeKey=view.world.runId+':'+view.world.visitId;
   let polling=false;
   const poll=async()=>{
     if(polling||presenceMutation.current||document.hidden)return;
     polling=true;const epoch=presenceEpoch.current;
     try{const pokemonId=selectedPokemonRef.current;const next=await request<WorldPresence>(endpoint+'/world-presence'+(pokemonId?'?pokemonId='+encodeURIComponent(pokemonId):''));
       if(!cancelled&&alive.current&&epoch===presenceEpoch.current&&!presenceMutation.current&&next.runId+':'+next.visitId===scopeKey){presenceRef.current=next;setPresence(next);}
     }catch(e){if(!cancelled&&alive.current&&epoch===presenceEpoch.current&&!presenceMutation.current){if(!presenceRef.current)setError(e instanceof Error?e.message:'Multiplayer presence unavailable.');}}
     finally{polling=false;}
   };
   void poll();const timer=window.setInterval(()=>void poll(),PRESENCE_POLL_MS);
   return()=>{cancelled=true;window.clearInterval(timer);if(presenceScopeRef.current===scopeKey){void fetch(endpoint+'/world-presence',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'leave'})}).catch(()=>undefined);}presenceRef.current=null;setPresence(null);};
 },[supported,multiplayerPlayer,view?.world?.runId,view?.world?.visitId,endpoint]);
 const sendPresence=useCallback(async(command:{kind:'move';direction:Direction}|{kind:'door';key:string})=>{
   if(presenceMutation.current)throw Error('Movement already pending.');
   presenceMutation.current=true;presenceEpoch.current++;
   const scope=presenceScopeRef.current;
   try{const current=presenceRef.current??await refreshPresence();
     const next=await request<WorldPresence>(endpoint+'/world-presence','POST',{...command,sequence:current.self.sequence+1});
     if(next.runId+':'+next.visitId!==scope||presenceScopeRef.current!==scope)throw Error('Adventure location changed.');
     presenceRef.current=next;setPresence(next);return next;
   }
   catch(error){if(presenceScopeRef.current===scope)await refreshPresence().catch(()=>undefined);throw error;}
   finally{presenceMutation.current=false;}
 },[endpoint,refreshPresence]);

 // The adventure endpoint returns server-projected authoritative journal entries.
 const messages: ActivityMessage[] = (view?.journal ?? []).map(event => ({
   type: ['campaign-started','campaign-pause','campaign-resume','campaign-complete','campaign-archive'].includes(event.kind) ? 'system' : 'adventure',
   content: event.message,
   timestamp: new Date(event.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
 }));
 if (error) messages.push({ type: 'system', content: error });
 if (retry) messages.push({ type: 'system', content: 'Previous action not confirmed.' });
 if (view?.next.recovery && !messages.some(message => message.content === view.next.recovery)) messages.push({ type: 'system', content: view.next.recovery });
 return <div className={styles.shell+' '+styles.liveShell}>
   <header className={styles.liveHeader}><div><small>ADVENTURE</small><strong>{view?.campaign.name??'Opening adventure'}</strong></div><details ref={menu} className={styles.worldMenu}><summary>Menu</summary><div><Link href="/campaigns">Save & exit</Link><Link href={base+'/history'}>Battle journal</Link>{view?.campaign.storyVersion&&<Link href={base+'/story'}>Chapter map</Link>}<button disabled={busy} onClick={()=>void reload()}>Refresh progress</button><button disabled={busy||modal||!supported} onClick={()=>{if(menu.current)menu.current.open=false;setShopOpen(false);setBagOpen(true);}}>Bag</button></div></details></header>
   {!modal&&(error||retry)&&<section className={styles.dialogue} role="alert"><p>{error||'The previous action was not confirmed.'}</p>{retry&&view?.next.revision===retry.expectedRevision&&<><button disabled={busy} onClick={()=>void send(retry)}>Retry same action</button><button disabled={busy} onClick={()=>{setRetry(null);void reload();}}>Discard request and refresh</button></>}</section>}
   {!view?<p role="status">Load a saved adventure to continue.</p>:!supported?<section className={styles.dialogue}><h2>2D map unavailable</h2><p>Start a published Bellwater template as a player with a saved roster in a solo campaign, or in a multiplayer campaign with an eligible owned roster. Other maps are not connected yet.</p><Link href={base+'/studio'}>GM Studio</Link></section>:<>
     
     {view.next.recovery&&<p role="status">{view.next.recovery}</p>}
     {<BellwaterPreview key={id+':'+view.world!.runId+':'+view.world!.visitId} sprites={sprites} npcs={npcs} activityPanel={<RPGActivityPanel messages={messages} title="Adventure" />} live={{view,members:members.length?members:savedParty,busy:busy||!!retry||modal||bagOpen||(!view.next.capabilities.manager&&!members.length)||multiplayerPlayer&&!presence,multiplayer:multiplayerPlayer,presence,onMove:direction=>sendPresence({kind:'move',direction}),onDoor:key=>sendPresence({kind:'door',key}),onCommand:send,canHeal,onHeal:heal,onShop:()=>{setShopOpen(true);setBagOpen(true);}}}/> }
     {completionOpen&&<WorldCompletionModal view={view}/>}
     {bagOpen&&!modal&&<WorldBagModal id={id} shop={shopOpen} onBuy={buy} onSell={sell} onUse={useMedicine} targets={members} shopBusy={busy||!!retry} shopError={error} revision={view.next.revision} onClose={()=>setBagOpen(false)} returnFocus={()=>menu.current?.querySelector('summary')}/>}
     {modal&&<WorldEncounterModal key={view.next.encounter!.id} view={view} arena={arena} busy={busy} error={error} retry={!!retry} onRetry={()=>{if(retry)void send(retry)}} onDiscard={()=>{setRetry(null);void reload()}} onRefresh={()=>void reload()} onAction={encounter}/>}
     {recoveryOpen&&<WorldRecoveryModal view={view} party={savedParty} allowed={recoveryAllowed} canHeal={canHeal} busy={busy} error={error} retry={!!retry} onRetry={()=>{if(retry)void send(retry)}} onRefresh={()=>{setRetry(null);void reload()}} onHeal={heal} onTravel={connectionId=>{if(view.world)void send({commandId:crypto.randomUUID(),expectedRevision:view.next.revision,command:{kind:'travel',visitId:view.world.visitId,connectionId}})}}/>}
   </>}
 </div>;
}
