import type {CampaignRoster} from '../components/campaign/CampaignTeamPreview';
import type {PartyPokemon} from './bellwater-preview';
export function eligibleWorldPokemon(roster:CampaignRoster|null,slots?:readonly (string|null)[],includeFainted=false):PartyPokemon[]{
 const owned=roster?.pokemon??[];
 const selected=slots===undefined?owned:slots.flatMap(id=>owned.filter(p=>p.id===id));
 return selected.map(p=>({id:p.id,name:p.data.given_name?.trim()||p.name,number:p.number,level:p.data.current_level??p.data.level,hp:p.data.current_hit_points??p.data.hit_points,max:p.data.hit_points}))
  .filter(p=>Number.isInteger(p.number)&&p.number>0&&Number.isFinite(p.hp)&&(includeFainted?p.hp>=0:p.hp>0)&&p.max>0);
}
export function selectWorldParty(eligible:readonly PartyPokemon[],ids:readonly string[],leader:string):PartyPokemon[]{
 if(ids.length<1||ids.length>6||new Set(ids).size!==ids.length||!ids.includes(leader))throw Error('Choose one to six unique eligible Pokemon and a leader.');
 const byId=new Map(eligible.map(p=>[p.id,p]));const order=[leader,...ids.filter(id=>id!==leader)];
 return order.map(id=>{const p=byId.get(id);if(!p)throw Error('Selection is not in your eligible campaign roster.');return p;});
}
