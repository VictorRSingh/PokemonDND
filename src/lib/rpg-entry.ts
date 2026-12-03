import type {AdventureView} from './adventure-view';
import {supportsLiveWorld} from './bellwater-live';
export function adventureEntry(view:AdventureView,base:string,_development?:boolean){
 if(view.next.state==='completed'||view.next.state==='closed'||view.world?.status==='completed'||view.world?.status==='ended')return view.campaign.storyVersion&&view.campaign.status==='active'&&view.world?.status==='completed'?base+'/story':base+'/history';
 if(supportsLiveWorld(view))return base+'/world';
 return view.next.target?.href??base+'/adventure';
}
export function setupStage(view:AdventureView,healthy:number){
 if(view.world||!['draft','legacy'].includes(view.next.state))return 'resume';
 if(!view.next.capabilities.manager||view.campaign.status!=='active')return 'standard';
 if(view.next.capabilities.player&&(!view.trainer||healthy===0))return 'party';
 if(view.next.state!=='draft')return 'standard';
 return 'world';
}
