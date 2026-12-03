import {useEffect,useState} from 'react';
import {FaLock,FaPlus,FaCheck,FaSearch,FaStar} from 'react-icons/fa';
import {GameButton,PokemonSprite} from '@/components/game/GameUI';
import type {CampaignRoster,CampaignPokemonPreview} from './CampaignTeamPreview';
import type {PartyPokemon} from '@/lib/bellwater-preview';
type Species={number:string|number;name:string;type?:string[];level?:number;hit_points?:number;armor_class?:number;starting_moves?:string[];moves?:Record<string,string[]>;abilities?:string[];stats?:Record<string,{value:number}>};
const types=['normal','fire','water','grass','electric','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
const typeOf=(s:Species|CampaignPokemonPreview|undefined)=>{const t=s&&('data' in s?s.data.type:s.type);return t?.map(x=>x.trim().toLowerCase()).find(x=>types.includes(x))??'normal';};
export default function AdventurePokemonLibrary({roster,eligible,chosen,leader,onToggle,onLeader,trainer}:{roster:CampaignRoster|null;eligible:PartyPokemon[];chosen:string[];leader:string;onToggle:(id:string)=>void;onLeader:(id:string)=>void;trainer:React.ReactNode}){
 const [catalog,setCatalog]=useState<Species[]>([]),[error,setError]=useState(''),[filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[focus,setFocus]=useState<{number:number;id?:string}>(),[tab,setTab]=useState<'summary'|'moves'|'stats'>('summary'),[mobile,setMobile]=useState(false),[limit,setLimit]=useState(100);
 useEffect(()=>{let live=true;fetch('/data/pokemon_master_list.json').then(r=>{if(!r.ok)throw Error('Catalog unavailable');return r.json()}).then((data:Species[])=>{if(live)setCatalog(Array.isArray(data)?data.filter(x=>Number(x.number)>0&&typeof x.name==='string'):[])}).catch(()=>{if(live)setError('Full catalog could not be loaded. Your owned Pokemon are still available.');});return()=>{live=false}},[]);
 const owned=roster?.pokemon??[],eligibleIds=new Set(eligible.map(p=>p.id));
 const rows=[...owned.map(p=>({number:p.number,name:p.data.given_name?.trim()||p.name,id:p.id,type:typeOf(p)})),...catalog.filter(s=>!owned.some(p=>p.number===Number(s.number))).map(s=>({number:Number(s.number),name:s.name,id:undefined,type:typeOf(s)}))].sort((a,b)=>a.number-b.number);
 const visible=rows.filter(x=>(filter==='all'||(filter==='owned'?!!x.id:!x.id))&&(x.name.toLowerCase().includes(search.toLowerCase().trim())||String(x.number)===search.trim()));
 const selected=focus??(owned.length?{number:owned[0].number,id:owned[0].id}:catalog[0]?{number:Number(catalog[0].number)}:undefined);
 const p=owned.find(x=>x.id===selected?.id),s=catalog.find(x=>Number(x.number)===selected?.number),name=p?.data.given_name?.trim()||p?.name||s?.name||'Choose a Pokemon',level=p?.data.current_level??p?.data.level??s?.level??1;
 const hp=p?(p.data.current_hit_points??p.data.hit_points):undefined,max=p?.data.hit_points??s?.hit_points, equipped=p?.data.selected_moves??[],available=Array.from(new Set([...(s?.starting_moves??[]),...(s?.moves?.starting_moves??[]),...Object.entries(s?.moves??{}).flatMap(([key,m])=>/^\d+$/.test(key)&&Number(key)<=level&&Array.isArray(m)?m:[]),...equipped]));
 const ready=!!p&&eligibleIds.has(p.id),inParty=!!p&&chosen.includes(p.id);
 return <div className="adventure-prepare-grid">
 <section className="prepare-detail game-card">
  <div className="prepare-detail-heading"><h2>Prepare your party</h2><GameButton variant="secondary" className="prepare-library-open" onClick={()=>setMobile(true)}>Browse Pokemon</GameButton></div>
  <div className="prepare-showcase" data-type={typeOf(p??s)}><div><small>#{selected?.number??'---'} · {p?'Owned':'Catalog preview'}</small><h2>{name}</h2><p>Level {level} · {typeOf(p??s)}</p>{p&&<><progress max={Math.max(1,max??1)} value={Math.max(0,hp??0)}/><small>{hp}/{max} HP</small></>}</div>{selected&&<PokemonSprite number={selected.number} name={name}/>}</div>
  <div className="prepare-tabs" role="group" aria-label="Pokemon details">{(['summary','moves','stats'] as const).map(t=><button key={t} type="button" aria-pressed={tab===t} onClick={()=>setTab(t)}>{t[0].toUpperCase()+t.slice(1)}</button>)}</div>
  {tab==='summary'&&<div className="prepare-copy"><h3>Abilities</h3>{(p?.data.abilities??s?.abilities??[]).map(a=><p key={a}>{a}</p>)}{p?.data.selected_ability&&<p><strong>Selected:</strong> {p.data.selected_ability}</p>}<h3>Equipped moves</h3><div className="prepare-move-grid">{equipped.length?equipped.map(m=><span key={m}>{m}</span>):<p>{p?'No equipped moves recorded.':'Unowned Pokemon are not playable.'}</p>}</div></div>}
  {tab==='moves'&&<div className="prepare-copy"><h3>Available level-based moves</h3><div className="prepare-move-grid">{available.map(m=><span data-equipped={equipped.includes(m)} key={m}>{m}{equipped.includes(m)&&<FaCheck/>}</span>)}</div><small>Reference only; equipped moves come from the saved Pokemon sheet.</small></div>}
  {tab==='stats'&&<div className="prepare-copy"><h3>Ability scores</h3><div className="prepare-move-grid">{Object.entries(p?.data.stats??s?.stats??{}).map(([k,v])=><span key={k}>{k.toUpperCase()} <b>{typeof v==='number'?v:v?.value}</b></span>)}<span>AC <b>{p?.data.armor_class??s?.armor_class??'-'}</b></span></div></div>}
  {p&&<div className="prepare-buttons"><GameButton disabled={!ready||(!inParty&&chosen.length>=6)} onClick={()=>onToggle(p.id)} variant={inParty?'secondary':'primary'}>{inParty?'Remove from party':'Add to party'}</GameButton>{inParty&&<GameButton variant="secondary" disabled={leader===p.id} onClick={()=>onLeader(p.id)}><FaStar/>{leader===p.id?'Leader':'Make leader'}</GameButton>}</div>}
  <h3>Selected party · {chosen.length}/6</h3><div className="prepare-slots">{Array.from({length:6},(_,i)=>{const item=eligible.find(x=>x.id===chosen[i]);return <button type="button" key={i} aria-label={item?item.name:'Browse Pokemon'} onClick={()=>item?setFocus({number:item.number,id:item.id}):setMobile(true)}>{item?<><PokemonSprite name={item.name} number={item.number}/><small>{item.id===leader?'Leader':item.name}</small></>:<FaPlus/>}</button>})}</div>
 </section>
 <aside className={'prepare-library game-card'+(mobile?' prepare-library-opened':'')} aria-label="Pokemon library">
  <div className="prepare-detail-heading"><h2>Pokemon library</h2><GameButton className="prepare-library-close" variant="secondary" onClick={()=>setMobile(false)}>Done</GameButton></div>
  {trainer}
  <label className="prepare-search"><FaSearch/><input className="game-field" aria-label="Search Pokemon" placeholder="Search name or number" value={search} onChange={e=>{setSearch(e.target.value);setLimit(100)}}/></label>
  <div className="prepare-tabs" role="group" aria-label="Ownership filter">{['all','owned','unowned'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);setLimit(100)}}>{f[0].toUpperCase()+f.slice(1)}</button>)}</div>
  {error&&<p role="status">{error}</p>}
  <div className="prepare-species-grid">{visible.slice(0,limit).map(x=><button key={x.id??'species-'+x.number+'-'+x.name} type="button" data-type={x.type} data-owned={!!x.id} aria-pressed={selected?.number===x.number&&selected.id===x.id} aria-label={x.name+(x.id?' owned':' unowned')} title={x.id&&chosen.includes(x.id)?"Double-click to remove from party":undefined} onDoubleClick={()=>{if(x.id&&chosen.includes(x.id))onToggle(x.id)}} onClick={()=>{setFocus({number:x.number,id:x.id});setTab('summary');setMobile(false)}}><PokemonSprite name={x.name} number={x.number}/><small>{x.name}</small>{x.id?chosen.includes(x.id)?<FaCheck className="prepare-card-icon"/>:null:<FaLock className="prepare-card-icon"/>}</button>)}</div>
  {!visible.length&&<p>No matching Pokemon.</p>}{visible.length>limit&&<GameButton variant="secondary" onClick={()=>setLimit(n=>n+100)}>Show more</GameButton>}
  <small>{new Set(owned.map(x=>x.number)).size} owned species · {catalog.length} catalog entries</small>
 </aside>
 </div>;
}
