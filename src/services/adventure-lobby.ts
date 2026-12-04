import {createHash} from 'node:crypto';
import {and,eq,sql} from 'drizzle-orm';
import {db} from '@/db';
import {campaignCharacters,campaignPokemon} from '@/db/schema/campaigns';
import {ApiError} from '@/lib/game-api';
import {eligibleWorldPokemon,selectWorldParty} from '@/lib/world-roster';
import type {AdventureLobby,LobbyPokemon} from '@/lib/adventure-lobby';
import type {LobbyInput} from '@/lib/adventure-lobby-input';
import {requireCampaignMember,campaignPermissions,type CampaignAccess} from './campaign-permissions';
import {readProgress,writeAdventure,type AdventureTx} from './adventure-store';
import {readTravellingTeam} from './travelling-team';
import {campaignStartState} from './campaign-start';
type Choice={memberId:string;configurationRevision:number;ids?:string[];leader?:string;fingerprint?:string};
type Config={revision:number;definitionId:string;settingsFingerprint:string};
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function config(tx:AdventureTx,id:string){
 const {rows:[row]}=await tx.execute<Config>(sql`select revision, detail->>'definitionId' as "definitionId",detail->>'settingsFingerprint' as "settingsFingerprint" from adventure_events where campaign_id=${id} and kind='lobby-configured' order by revision desc limit 1`);
 return row;
}
function settingsFingerprint(access:CampaignAccess){return hash([access.campaign.settings,access.campaign.dmMode,access.campaign.playMode,access.campaign.status]);}
async function selectedParty(tx:AdventureTx,access:CampaignAccess,memberId:string,ids:string[],leader:string){
 const [character]=await tx.select().from(campaignCharacters).where(eq(campaignCharacters.memberId,memberId));
 if(!character)throw new ApiError(409,'Choose your trainer first.');
 const pokemon=await tx.select().from(campaignPokemon).where(eq(campaignPokemon.characterId,character.id));
 const slots=access.campaign.settings.progressionRevision?(await readTravellingTeam(tx,access.campaign.id,character.id)).slots:undefined;
 let chosen;try{chosen=selectWorldParty(eligibleWorldPokemon({character,pokemon},slots),ids,leader);}catch{throw new ApiError(409,'Select one to six healthy Pokemon from your own eligible roster.');}
 const party:LobbyPokemon[]=chosen.map(p=>({...p,moves:pokemon.find(x=>x.id===p.id)?.data.selected_moves??[]}));
 return {party,fingerprint:hash(chosen.map(p=>{const x=pokemon.find(x=>x.id===p.id)!;return [x.id,x.updatedAt,x.data];}))};
}
export async function readLobby(tx:AdventureTx,access:CampaignAccess):Promise<AdventureLobby>{
 const id=access.campaign.id,permissions=campaignPermissions(access),c=await config(tx,id),progress=await readProgress(tx,id);
 const open=access.campaign.status==='active'&&!progress.run_id&&(await campaignStartState(tx,access.campaign))==='pre-game';
 const {rows:members}=await tx.execute<{id:string;name:string;userId:string;player:boolean}>(sql`select m.id,coalesce(u.name,'Player') as name,m.user_id as "userId",m.is_player as player from campaign_members m join users u on u.id=m.user_id where m.campaign_id=${id} and m.status='active' order by m.joined_at,m.id`);
 const {rows:choices}=await tx.execute<{detail:Choice}>(sql`select distinct on (detail->>'memberId') detail from adventure_events where campaign_id=${id} and kind in ('lobby-ready','lobby-unready') order by detail->>'memberId',revision desc`);
 const players=await Promise.all(members.map(async m=>{
  const saved=choices.find(x=>x.detail.memberId===m.id)?.detail;
  let party:LobbyPokemon[]=[],ready=false;
  if(m.player&&c&&saved?.configurationRevision===c.revision&&saved.ids&&saved.leader){
   try{const current=await selectedParty(tx,access,m.id,saved.ids,saved.leader);party=current.party;ready=current.fingerprint===saved.fingerprint&&c.settingsFingerprint===settingsFingerprint(access);}catch(e){if(!(e instanceof ApiError))throw e;}
  }
  return {memberId:m.id,name:m.name,own:m.id===access.membership.id,host:m.userId===access.campaign.ownerId,player:m.player,ready,party,leader:party[0]?.id??null,...(m.id===access.membership.id&&c&&saved?.configurationRevision===c.revision&&saved.ids&&saved.leader?{confirmedSelection:{ids:saved.ids,leader:saved.leader}}:{})};
 }));
 const all=players.filter(p=>p.player);
 const {rows:[definition]}=c?await tx.execute<{title:string}>(sql`select title from adventure_definitions where campaign_id=${id} and id=${c.definitionId}`):{rows:[]};
 const configurationCurrent=!!c&&c.settingsFingerprint===settingsFingerprint(access);
 return {campaignId:id,revision:progress.revision,definitionId:c?.definitionId??null,definitionTitle:definition?.title??null,configurationRevision:c?.revision??null,configurationCurrent,manager:permissions.owner||permissions.dm,open,canStart:open&&configurationCurrent&&all.length>=(access.campaign.playMode==="multiplayer"?2:1)&&all.every(p=>p.ready),players};
}
export function getAdventureLobby(id:string,user:string){return db.transaction(async tx=>{await tx.execute(sql`select id from campaigns where id=${id} for share`);return readLobby(tx,await requireCampaignMember(user,id,tx));});}
export function lobbyCommand(id:string,user:string,input:LobbyInput){return writeAdventure(id,user,'adventure-lobby',input,async(tx,access,progress)=>{
 const lobby=await readLobby(tx,access),command=input.command;
 if(!lobby.open)throw new ApiError(409,'The pre-adventure lobby is closed.');
 if(command.kind==='configure'){
  if(!lobby.manager)throw new ApiError(403,'Only the host or GM can configure the adventure.');
  const {rows}=await tx.execute(sql`select id from adventure_definitions where campaign_id=${id} and id=${command.definitionId}`);
  if(!rows.length)throw new ApiError(404,'Adventure definition not found.');
  return {kind:'lobby-configured',detail:{definitionId:command.definitionId,settingsFingerprint:settingsFingerprint(access)}};
 }
 if(!access.membership.isPlayer)throw new ApiError(403,'Player permission required.');
 if(command.kind==='unready')return {kind:'lobby-unready',detail:{memberId:access.membership.id,configurationRevision:lobby.configurationRevision}};
 if(!lobby.definitionId||lobby.definitionId!==command.definitionId||lobby.configurationRevision===null)throw new ApiError(409,'The host must confirm the adventure first.');
 const c=await config(tx,id);if(c.settingsFingerprint!==settingsFingerprint(access))throw new ApiError(409,'Adventure settings changed. Ask the host to confirm again.');
 const selected=await selectedParty(tx,access,access.membership.id,command.ids,command.leader);
 return {kind:'lobby-ready',detail:{memberId:access.membership.id,configurationRevision:lobby.configurationRevision,ids:command.ids,leader:command.leader,fingerprint:selected.fingerprint}};
 });}
export async function requireLobbyLaunch(tx:AdventureTx,access:CampaignAccess,definitionId:string,explicit:boolean){
 const c=await config(tx,access.campaign.id);
 if(!explicit&&(!c||access.campaign.startedAt)&&!(access.campaign.playMode==="multiplayer"&&access.campaign.experienceType==="adventure"&&!access.campaign.startedAt))return;
 const lobby=await readLobby(tx,access);
 if(lobby.definitionId!==definitionId||!lobby.canStart)throw new ApiError(409,'Confirm the world and wait for every active player to ready up. Multiplayer requires at least two players.');
 return lobby;
}
