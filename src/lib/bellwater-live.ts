import type {AdventureView} from './adventure-view';
import type {AdventureCommand} from './adventure-input';
import {worldIntentToCommand} from './world-adventure-bridge';
import {initialPreview,currentArea,startPoint,type Preview,type Location,type Area,nearby} from './bellwater-preview';
export function supportsLiveWorld(view:AdventureView){
 const inWorld=['scene','exploration','discovered','preparation','readiness','battle','battle-paused','results','recovery'].includes(view.next.state);
 const modeSupported=view.campaign.playMode==='solo'||view.campaign.playMode==='multiplayer'&&inWorld
  &&(view.next.capabilities.manager||view.next.capabilities.player&&view.trainer);
 return view.world?.mapProfile==='bellwater-v1'&&modeSupported&&(view.campaign.playMode==='multiplayer'||view.next.capabilities.player&&view.trainer)
  &&['landing','causeway','tower'].includes(view.world.location);
}
export function projectLiveWorld(view:AdventureView,previous:Preview,count:number,newVisit:boolean):Preview{
 if(!supportsLiveWorld(view)||!view.world)throw Error('This adventure has no supported Bellwater world map.');
 const world=view.world,location=world.location as Location;
 const reset=newVisit||previous.location!==location;
 const position=reset?startPoint[location]:previous.position;
 const availableKeys=[...world.actions.filter(a=>!a.attempt&&(a.key!=='report'||world.objectives.every(o=>!o.required||o.status==='completed'))).map(a=>a.key),...(world.encounterChoices??[]).map(a=>a.key),...world.connections.filter(c=>c.origin===location).map(c=>c.key)];
 return {...previous,location,area:reset?location:currentArea(previous),position,
 followers:Array.from({length:Math.max(0,count-1)},(_,i)=>reset?position:previous.followers[i]??position),
 revision:view.next.revision,visited:world.locations.filter(l=>l.visited).map(l=>l.key as Location),availableKeys,
 asked:world.requests.some(r=>r.own&&r.choiceId==='ask'&&r.status==='accepted')||previous.asked,
 gate:!['scene','exploration'].includes(view.next.state)||view.campaign.status!=='active',
 dialogue:reset?undefined:previous.dialogue,
 message:view.journal[0]?.message??world.narrative};
}
export function liveMarkerCommand(view:AdventureView,state:Preview,id:string):AdventureCommand|null{
 if(!supportsLiveWorld(view)||!view.world||state.gate||state.revision!==view.next.revision||state.location!==view.world.location)return null;
 const marker=nearby(state);
 if(!marker||marker.kind==='door'||marker.kind==='service')return null;
 if(marker.kind==='choose'&&view.world.actions.find(a=>a.key===marker.key)?.attempt)return null;
 return worldIntentToCommand(view,{kind:marker.kind,key:marker.key},id);
}
export function liveEncounterCommand(view:AdventureView,id:string,kind:'prepare'|'settle'|'decline'):AdventureCommand{
 if(!supportsLiveWorld(view)||!view.world||!view.next.encounter)throw Error('Encounter unavailable');
 const e=view.next.encounter;
 if(kind==='prepare')return worldIntentToCommand(view,{kind:'prepare-encounter',key:e.id},id);
 if(kind==='decline'){if(!e.canDecline)throw Error('Encounter cannot be declined');return {commandId:id,expectedRevision:view.next.revision,command:{kind:'decline-encounter',visitId:view.world.visitId,linkId:e.id}};}
 if(view.next.state!=='results'||!e.canSettle||e.version===undefined)throw Error('Result is not ready to settle');
 return {commandId:id,expectedRevision:view.next.revision,command:{kind:'settle-encounter',visitId:view.world.visitId,linkId:e.id,encounterVersion:e.version}};
}
export type WorldPresence={runId:string;visitId:string;intervalMs:number;expiresAfterSeconds:number;self:{memberId:string;player:string;pokemonId:string;pokemon:string;number:number;area:Area;x:number;y:number;sequence:number;own:boolean};players:Array<{memberId:string;player:string;pokemonId:string;pokemon:string;number:number;area:Area;x:number;y:number;sequence:number;own:boolean}>};
export const initialLiveWorld=(view:AdventureView,count:number)=>projectLiveWorld(view,initialPreview(),count,true);
