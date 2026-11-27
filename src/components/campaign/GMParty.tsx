import {useEffect,useRef,useState} from 'react';
import {GameButton,GameLink,GameLoadingState,PokemonSprite} from '@/components/game/GameUI';
import {TrainerAvatar} from '@/components/game/GameLayout';
import type {Member} from '@/lib/campaign-client';
import {request} from '@/lib/game-client';
import CampaignDialog from './CampaignDialog';
import {savedHP,type CampaignPokemonPreview} from './CampaignTeamPreview';
type RosterEntry=CampaignPokemonPreview&{trainerName:string};

type Party={rows:RosterEntry[];hasMore:boolean;scope:'own'|'campaign'};
export default function GMParty({campaignId,compact=false,canPlay}:{campaignId:string;compact?:boolean;canPlay:boolean}){
 const base='/campaigns/'+encodeURIComponent(campaignId);
 const [members,setMembers]=useState<Member[]>();
 const [party,setParty]=useState<Party>();
 const [page,setPage]=useState(0);
 const [retry,setRetry]=useState(0);
 const [error,setError]=useState('');
 const [selected,setSelected]=useState<RosterEntry>();
 const trigger=useRef<HTMLButtonElement|null>(null);
 useEffect(()=>{
  let live=true;
  setError('');setParty(undefined);
  Promise.all([request<Member[]>('/api'+base+'/members?trainers=1'),compact?Promise.resolve(undefined):request<Party>('/api'+base+'/gm-party?page='+page)])
   .then(([members,party])=>{if(live){setMembers(members.filter(member=>member.status==='active'&&member.isPlayer));setParty(party);}})
   .catch(error=>{if(live)setError(error.message);});
  return()=>{live=false;};
 },[base,campaignId,compact,page,retry]);
 function close(){setSelected(undefined);requestAnimationFrame(()=>trigger.current?.focus());}
 return <section className="gm-panel"><h2>{compact?'Party overview':'Campaign party'}</h2>
  {error?<p role="alert">{error} <GameButton variant="secondary" onClick={()=>setRetry(value=>value+1)}>Try again</GameButton></p>:!members?<GameLoadingState>Loading party…</GameLoadingState>:<>
   {!members.length&&<p>No active trainer members.</p>}
   {members.map(member=><article className="gm-entry gm-row" key={member.id}>
    <TrainerAvatar image={member.image} name={member.name}/><div><strong>{member.trainerName??member.name??'Trainer'}</strong><p>{member.trainerName?'Campaign trainer':'Trainer profile unavailable'}</p></div>
   </article>)}
   {!compact&&party&&<>
    <h3>Saved Pokémon</h3>
    <p>{party.scope==='own'?'Multiplayer roster details are scoped to your own trainer. See registered combatants and readiness in the saved encounter.':'Saved campaign HP is separate from encounter HP.'}</p>
    {!party.rows.length&&<p>No Pokémon visible to this campaign role.</p>}
    {party.rows.map(pokemon=><article className="gm-entry gm-row" key={pokemon.id}>
     <PokemonSprite number={pokemon.number} name={pokemon.name}/>
     <div className="gm-grow"><strong>{pokemon.data.given_name||pokemon.name}</strong><p>{pokemon.trainerName} · Lv. {pokemon.data.current_level??pokemon.data.level} · {savedHP(pokemon)}/{pokemon.data.hit_points} HP</p>
     <progress aria-label={pokemon.name+' saved HP'} value={Math.max(0,savedHP(pokemon))} max={Math.max(1,pokemon.data.hit_points)}/></div>
     <GameButton variant="secondary" onClick={event=>{trigger.current=event.currentTarget;setSelected(pokemon);}}>Inspect {pokemon.data.given_name||pokemon.name}</GameButton>
    </article>)}
    {(page>0||party.hasMore)&&<div className="gm-row"><GameButton variant="secondary" disabled={!page} onClick={()=>setPage(value=>value-1)}>Previous roster page</GameButton><GameButton variant="secondary" disabled={!party.hasMore} onClick={()=>setPage(value=>value+1)}>Next roster page</GameButton></div>}
    {canPlay&&<GameLink href={base+'/pokemon'} variant="secondary">My Pokémon</GameLink>}
   </>}
  </>}
  {selected&&<CampaignDialog title={selected.data.given_name||selected.name} onClose={close}>
   <PokemonSprite number={selected.number} name={selected.name}/>
   <p>{selected.name} · {selected.trainerName} · {savedHP(selected)}/{selected.data.hit_points} saved HP</p>
   <p>{selected.data.type?.join(' / ')}</p>
   {!!selected.data.selected_moves?.length&&<p>Moves · {selected.data.selected_moves.join(', ')}</p>}
  </CampaignDialog>}
 </section>;
}
