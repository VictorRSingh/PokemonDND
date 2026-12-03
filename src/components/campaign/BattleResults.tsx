import {useRef,useState,type KeyboardEvent} from 'react';
import Link from 'next/link';
import {FaTrophy,FaStar,FaUsers,FaCrosshairs,FaBookOpen,FaGift} from 'react-icons/fa';
import AttackBreakdown from './AttackBreakdown';
import CampaignDialog from './CampaignDialog';
import {CombatPortrait,CombatConditions} from './CombatPresentation';
import {GameLink} from '@/components/game/GameUI';
import type {GameDataRegistry} from '@/engine/data';
import type {BattleArchive,RecordedEvent} from '@/lib/battle-results';
import {archiveDate,archivedParty,archivedLog,capturedTargets,combatContributions,encounterTitle,eventDetail,outcome,outcomeLabels,recordedEvents} from '@/lib/battle-results';

const tabs=['Performance','Battle Timeline','Progression'] as const;
const filters=['All events','Combat','Movement','Dice'] as const;
const pageSize=40;
const eventTitles:Record<string,string>={created:'Encounter created',capture:'Capture attempt',start:'Battle began','end-turn':'Turn ended',move:'Combatant moved',attack:'Pokémon move',trainer:'Trainer action',switch:'Pokémon switched',deploy:'Pokémon deployed','replace-fainted':'Fainted Pokémon replaced','decline-replacement':'Replacement declined','encounter-policy':'Encounter policies changed',terminate:'Encounter ended',pause:'Encounter paused',resume:'Encounter resumed',ai:'Automated opponent action',ruling:'GM ruling',ready:'Readiness changed',register:'Combatant registered','remove-setup':'Combatant removed','deploy-setup':'Deployment changed',environment:'Battlefield conditions changed',dash:'Dash',dodge:'Dodge',disengage:'Disengage',map:'Map updated',place:'Starting position set',configure:'Battle settings updated'};
function RecordedDice({rolls}:{rolls:NonNullable<ReturnType<typeof eventDetail>['rolls']>}){
 const valid=rolls.filter(d=>Number.isInteger(d.max)&&Number.isInteger(d.value)&&d.max>0&&d.value>=0&&d.value<=d.max);
 return valid.length?<div className="recorded-dice" aria-label="Recorded dice results">{valid.map((die,i)=><div key={i} className="recorded-die" data-die={die.max} data-natural={die.max===20&&(die.value===20||die.value===1)?die.value:undefined} title={die.label}><span className="recorded-die-face" aria-label={'d'+die.max+' rolled '+die.value}>{die.value}</span><span><strong>d{die.max}</strong><small>{die.roller?die.roller+' - ':''}{die.label}</small></span></div>)}</div>:null;
}
export function BattleTimeline({events,legacy=[],sandbox=false}:{events:RecordedEvent[];legacy?:readonly string[];sandbox?:boolean}){
 const [filter,setFilter]=useState<typeof filters[number]>('All events');
 const [visible,setVisible]=useState(pageSize);
 const ordered=recordedEvents(events);
 const shown=ordered.filter(event=>filter==='All events'||filter==='Dice'&&!!eventDetail(event.details).rolls?.length||filter==='Movement'&&event.kind==='move'||filter==='Combat'&&['attack','trainer','switch','deploy','replace-fainted','ai','ruling','capture'].includes(event.kind));
 return <section aria-label="Recorded battle timeline">
  {ordered.length>0&&<div className="journal-buttons" role="group" aria-label="Timeline filter">{filters.map(value=><button key={value} aria-pressed={filter===value} onClick={()=>{setFilter(value);setVisible(pageSize);}}>{value}</button>)}</div>}
  {ordered.length===0&&legacy.length>0&&<p>{sandbox?'Local combat log.':'Archived log excerpt. Event sequence and dice details are unavailable.'}</p>}
  <ol className="archive-events">
  {ordered.length ? shown.slice(0,visible).map(event=>{const {message,rolls,attackBreakdown}=eventDetail(event.details);return <li key={event.version}>
   <h3>{eventTitles[event.kind]??'Recorded encounter event'}</h3>{message&&<p>{message}</p>}
   {attackBreakdown?<AttackBreakdown attack={attackBreakdown}/>:!!rolls?.length&&<RecordedDice rolls={rolls}/>}
   {!!rolls?.length&&<details><summary>Dice · {rolls.length} recorded</summary><ul>{rolls.map((die,i)=><li key={i}>{die.roller?die.roller+' · ':''}{die.label} · d{die.max} = {die.value}</li>)}</ul></details>}
  <details><summary>Record details</summary><p>Version {event.version} · {event.kind}</p></details>
  </li>;}) : legacy.slice(0,visible).map((line,index)=><li key={index}>{line}</li>)}
  </ol>
  {!(ordered.length?shown.length:legacy.length)&&<p>No recorded events match.</p>}
  {(ordered.length?shown.length:legacy.length)>visible&&<button onClick={()=>setVisible(value=>value+pageSize)}>Show more events</button>}
 </section>;
}

export default function BattleResults({archive,campaignId,encounterId,registry,sandbox=false,onReplay,round,search,localLog,trainerImages,embedded=false}:{
 archive:BattleArchive;campaignId:string;encounterId?:string;embedded?:boolean;registry?:GameDataRegistry|null;sandbox?:boolean;onReplay?:()=>void;round?:number;search?:string;localLog?:readonly string[];trainerImages?:Record<string,string>;
}){
 const [tab,setTab]=useState(0);
 const [inspected,setInspected]=useState('');
 const origin=useRef<HTMLButtonElement|null>(null);
 const {state,entry,events}=archive;
 const snapshot=state?.combatants??[];
 const party=snapshot.length?snapshot:archivedParty(entry?.summary);
 const roles=new Map(snapshot.map(actor=>[actor.id,actor]));
 const result=outcome(state?.result??entry?.summary.result,state?.status);
 const ordered=recordedEvents(events);
 const captures=capturedTargets(events);
 const rewards=ordered.flatMap(event=>eventDetail(event.details).rewards??[]);
 const recordedKinds=[['attack','Pokémon move commands'],['trainer','Trainer commands'],['move','Movement commands'],['switch','Switch commands']]
  .map(([kind,label])=>({label,count:ordered.filter(event=>event.kind===kind).length}))
  .filter(metric=>metric.count>0);
 const counts=combatContributions(events,new Set(party.map(actor=>actor.id)));
 const money=ordered.reduce((sum,e)=>sum+(eventDetail(e.details).moneyReward??0),0);
 const totalXp=rewards.reduce((sum,r)=>sum+r.xp,0);
 const recent=ordered.filter(e=>['attack','capture','ai','ruling','switch','use-potion'].includes(e.kind)&&eventDetail(e.details).message&&!eventDetail(e.details).message?.includes('No remaining usable action')).slice(-4);
 const moments=recent.length?recent.map(e=>({message:eventDetail(e.details).message!,rolls:eventDetail(e.details).rolls,attackBreakdown:eventDetail(e.details).attackBreakdown})):archivedLog(entry?.summary).slice(-4).map(message=>({message,rolls:undefined,attackBreakdown:undefined}));
 const allyCommands=party.filter(a=>a.sideId==='side-0').reduce((sum,a)=>sum+(counts.get(a.id)??0),0);
 const opponentCommands=party.filter(a=>a.sideId==='side-1').reduce((sum,a)=>sum+(counts.get(a.id)??0),0);
 const totalCommands=Array.from(counts.values()).reduce((a,b)=>a+b,0);
 const max=Math.max(1,...counts.values());
 const selected=party.find(actor=>actor.id===inspected);
 const current=roles.get(inspected);
 const model2=state&&'modelVersion' in state&&state.modelVersion===2?state:undefined;
 const finalRounds=entry?.summary.round??(model2?.round||round);
 const finalInitiative=new Set(state?.initiative.flatMap(slot=>slot.combatantIds));
 const alliesStanding=snapshot.filter(actor=>actor.sideId==='side-0'&&(model2||finalInitiative.has(actor.id))&&actor.currentHP>0&&!(actor.kind==='pokemon'&&actor.deployment==='recalled')).length;
 const defeated=snapshot.filter(actor=>actor.sideId==='side-1'&&actor.currentHP===0&&(finalInitiative.has(actor.id)||actor.kind==='pokemon'&&actor.deployment==='active')).length;
 const base='/campaigns/'+encodeURIComponent(campaignId);
 const journalQuery=new URLSearchParams(search);
 if(encounterId)journalQuery.set('entry',encounterId);
 const journalHref=base+'/history'+(journalQuery.size?'?'+journalQuery:'');
 function changeTab(event:KeyboardEvent<HTMLButtonElement>){
   const index=event.key==='ArrowRight'?(tab+1)%tabs.length:event.key==='ArrowLeft'?(tab+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:undefined;
   if(index===undefined)return;
   event.preventDefault();setTab(index);document.getElementById('archive-tab-'+index)?.focus();
 }
 return <div className={'battle-archive results-redesign'+(embedded?' results-embedded':'')}>
  <header className="archive-banner results-hero" data-outcome={result}>
   <p>{sandbox?'Local sandbox':archive.campaignName}{model2?' · Pokémon-only combat':''}</p><h1>{result==='victory'&&captures.size?'Capture successful':outcomeLabels[result]}</h1><h2>{archive.adventure?.title??encounterTitle(state?.kind??entry?.kind)}</h2>
   <p>{archiveDate(archive.completedAt)??(archiveDate(entry?.createdAt)?'Recorded '+archiveDate(entry?.createdAt):entry?'Archived encounter':'Battle summary')}</p>
   {sandbox&&<p>Temporary battle. Campaign history and progression are unavailable.</p>}
   {entry?.source==='legacy'&&<p>Legacy record · Unverified summary</p>}
   {!embedded&&<nav aria-label="Post-battle navigation">
    <GameLink href={base} variant={archive.adventure?'secondary':'primary'}>Return to Headquarters</GameLink>{!sandbox&&<GameLink href={journalHref} variant="secondary">Adventure Journal</GameLink>}{onReplay&&<button onClick={onReplay}>Replay encounter</button>}</nav>}
  </header>
  <div className="archive-stats results-metrics"><div><FaStar aria-hidden="true"/><strong>{rewards.length?"+"+totalXp+" XP":"None"}</strong><span>Recorded XP</span></div><div><FaGift aria-hidden="true"/><strong>{captures.size}</strong><span>Captured Pokémon</span></div>{finalRounds!==undefined&&<div><strong>{finalRounds}</strong><span>Final round</span></div>}
   {finalInitiative.size>0?<><div><strong>{alliesStanding}</strong><span>Allies standing in final initiative</span></div><div><strong>{defeated}</strong><span>Opponents fainted in final lineup</span></div></>:party.length>0&&<div><strong>{party.length}</strong><span>Recorded combatants</span></div>}
  </div>
  <div className="results-overview"><section aria-label="Final combatant condition" className="archive-party-section results-surface"><h2>Final party status</h2>
   {!party.length&&<p>Final combatant state is unavailable.</p>}
   {['side-0','side-1', 'other'].map(side=>{
    const group=party.filter(actor=>side==='other'?!['side-0','side-1'].includes(actor.sideId):actor.sideId===side);
    return group.length>0&&<section key={side} className="archive-party"><h3>{side==='side-0'?'Allies':side==='side-1'?'Opponents':'Other combatants'}</h3>
    <div className="archive-cards">{group.map(actor=>{
     const model=roles.get(actor.id);
     const species=model?.kind==='pokemon'?registry?.getSpecies(model.pokemon.speciesId):undefined;
     const inInitiative=state?.initiative.some(slot=>slot.combatantIds.includes(actor.id));
     return <button key={actor.id} data-health={actor.currentHP===0?'fainted':actor.currentHP*3<=actor.maximumHP?'low':'healthy'} onClick={event=>{origin.current=event.currentTarget;setInspected(actor.id);}} aria-label={'Inspect '+actor.name}>
      <span className="archive-portrait">{model&&registry?<CombatPortrait actor={model} registry={registry} trainerImage={trainerImages?.[actor.id]}/>:<span aria-hidden="true">{actor.name.slice(0,2).toUpperCase()}</span>}</span>
      <span><strong>{actor.name}</strong><small>{[species?.name??(model?.kind==='trainer'?'Trainer':undefined),model&&'Lv. '+model.level].filter(Boolean).join(' · ')}</small>
      <progress aria-label={actor.name+' final health'} value={actor.currentHP} max={Math.max(actor.maximumHP,1)}/>
      <small>{actor.currentHP}/{actor.maximumHP} HP · {actor.currentHP===0?'Fainted':actor.currentHP*3<=actor.maximumHP?'Low health':'Standing'}</small>
      <small>{captures.has(actor.id)?'Captured':model?.kind==='pokemon'&&model.deployment==='recalled'?'In reserve at finish':inInitiative?'In final initiative':'Participation unavailable'}</small></span>
     </button>;
    })}</div></section>;
   })}
  </section>
  <aside className="results-surface results-highlights"><h2><FaGift aria-hidden="true"/> Rewards &amp; highlights</h2>  {captures.size>0&&<section className="archive-capture-summary" aria-label="Captured Pokemon"><h2>Newly captured</h2>{party.filter(actor=>captures.has(actor.id)).map(actor=><p key={actor.id}><strong>{actor.name}</strong> — added to campaign collection</p>)}</section>}
  {rewards.length>0&&<section className="archive-capture-summary" aria-label="Experience rewards"><h2>Experience gained</h2>{rewards.map(r=><p key={r.pokemonId}>{r.name}: +{r.xp} XP {r.after>r.before?' ? Level '+r.before+' ? '+r.after:''}</p>)}</section>}
{money>0&&<p className="archive-capture-summary"><strong>+{money} Pokedollars</strong> earned</p>}{!rewards.length&&<p className="journal-caption">No confirmed experience rewards recorded.</p>}{!captures.size&&<p className="journal-caption">No successful capture recorded.</p>}<h3>Key recorded moments</h3>{moments.length?<ul>{moments.map((m,i)=><li key={i}>{m.attackBreakdown?<AttackBreakdown attack={m.attackBreakdown}/>:m.rolls?.length?<RecordedDice rolls={m.rolls}/>:null}<p>{m.message}</p></li>)}</ul>:<p>No recorded combat events available.</p>}</aside></div>
  <details className="archive-panels" open={embedded?undefined:true}><summary>Battle statistics &amp; timeline</summary>
   <div className="journal-buttons" role="tablist" aria-label="Battle details">{tabs.map((label,index)=><button key={label} id={'archive-tab-'+index} role="tab" aria-controls="archive-panel" aria-selected={tab===index} tabIndex={tab===index?0:-1} onClick={()=>setTab(index)} onKeyDown={changeTab}>{label}</button>)}</div>
   <div id="archive-panel" role="tabpanel" aria-labelledby={'archive-tab-'+tab} tabIndex={0}>
    {tab===0&&<><div className="results-performance-grid"><section><h2>Recorded contributions</h2>{counts.size>0?<ul className="archive-performance">{party.filter(actor=>counts.has(actor.id)).map(actor=><li key={actor.id} data-side={actor.sideId}><span>{actor.name}<small>{actor.sideId==='side-0'?'Ally':actor.sideId==='side-1'?'Opponent':'Other'}</small></span><meter min={0} max={max} value={counts.get(actor.id)!} aria-label={actor.name+' recorded commands'}/><strong>{counts.get(actor.id)} commands</strong></li>)}</ul>:<p>Attributed action counts are unavailable for this encounter.</p>}
    </section><section className="results-command-summary"><h2>Command breakdown</h2>{totalCommands>0?<><div className="results-donut" style={{background:"conic-gradient(#efc573 0 "+allyCommands/totalCommands*100+"%, #c98caa "+allyCommands/totalCommands*100+"% "+(allyCommands+opponentCommands)/totalCommands*100+"%, #70899a 0)"}}><span><strong>{totalCommands}</strong><small>Commands</small></span></div><p>Allies ? {allyCommands}</p><p>Opponents ? {opponentCommands}</p>{totalCommands>allyCommands+opponentCommands&&<p>Other ? {totalCommands-allyCommands-opponentCommands}</p>}</>:<p>No attributed commands.</p>}</section></div>{recordedKinds.length>0&&<div className="archive-stats">{recordedKinds.map(metric=><div key={metric.label}><strong>{metric.count}</strong><span>{metric.label}</span></div>)}</div>}{counts.size>0&&<p>Combatant counts include recorded commands with a combatant ID. Each stored version counts once.</p>}<p>Applied damage, healing and other contribution totals are unavailable in this record.</p></>}
    {tab===1&&<BattleTimeline events={events} legacy={entry?archivedLog(entry.summary):localLog} sandbox={sandbox}/>}
    {tab===2&&<><h2>Progression</h2><p>{sandbox?'Sandbox battles do not apply campaign progression.':rewards.length?'Experience rewards are shown above. Review pending advancement choices in My Pokemon.':'No confirmed XP, level changes or rewards are recorded for this encounter.'}</p><p>Roster progression is separate from the final battle snapshot.</p></>}
   </div>
  </details>
  {selected&&<CampaignDialog title={selected.name} onClose={()=>{setInspected('');requestAnimationFrame(()=>origin.current?.focus());}}>
   <p>{selected.currentHP}/{selected.maximumHP} final HP</p>
   {current?<><p>Level {current.level} · Armor class {current.armorClass}</p><CombatConditions actor={current}/>
    {current.kind==='pokemon'&&<><h3>Final move PP</h3>{current.pokemon.learnedMoves.length?<ul>{current.pokemon.learnedMoves.map(move=><li key={move.moveId}>{registry?.getMove(move.moveId)?.name??move.moveId} · {move.pp.kind==='limited'?move.pp.remaining+' PP':'Unlimited PP'}</li>)}</ul>:<p>No moves recorded.</p>}</>}</>:<p>Detailed historical snapshot unavailable.</p>}
  </CampaignDialog>}
 </div>;
}
