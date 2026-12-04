import {useEffect,useState} from 'react';
import {FaUsers,FaPlus,FaDoorOpen,FaCompass} from 'react-icons/fa';
import {requireSession} from '@/lib/require-session';
import {listCampaigns,type CampaignEntry} from '@/lib/campaign-client';
import {GameLink,GameLoadingState} from '@/components/game/GameUI';
export const getServerSideProps=requireSession;
export default function MultiplayerHub(){
 const [rooms,setRooms]=useState<CampaignEntry[]>(),[error,setError]=useState('');
 useEffect(()=>{let active=true;listCampaigns().then(r=>{if(active)setRooms(r.filter(e=>e.campaign.playMode==='multiplayer'&&e.campaign.experienceType==='adventure'));}).catch(e=>{if(active)setError(e.message);});return()=>{active=false};},[]);
 return <main className="game-container mp-hub"><GameLink href="/campaigns" variant="secondary">Back to adventures</GameLink><section className="mp-hero"><small>STEP 1 OF 3 · CO-OP EXPEDITIONS</small><h1><FaUsers/> Multiplayer</h1><p>Gather your Pokemon, invite your friends and explore together.</p><div className="mp-hub-actions"><GameLink href="/campaigns/multiplayer/create"><FaPlus/> Create Multiplayer Lobby</GameLink><GameLink href="/campaigns/join" variant="secondary"><FaDoorOpen/> Join lobby</GameLink></div></section><h2>Your multiplayer rooms</h2>{error&&<p role="alert">{error}</p>}{!rooms&&!error&&<GameLoadingState>Loading rooms...</GameLoadingState>}{rooms?.length===0&&<p>No rooms yet. Create one to begin.</p>}<div className="mp-room-list">{rooms?.map(({campaign,adventureStatus})=><GameLink key={campaign.id} variant="secondary" href={'/campaigns/'+campaign.id+(adventureStatus==='running'?'/adventure':adventureStatus==='completed'||adventureStatus==='ended'||campaign.status==='archived'||campaign.status==='completed'?'/history':'/lobby')}><FaCompass/> {campaign.name}<small>{adventureStatus==='running'?'Resume adventure':'Open room'}</small></GameLink>)}</div></main>;
}
