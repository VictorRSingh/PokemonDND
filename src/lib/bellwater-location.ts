import {currentArea,type Preview,type Location,type Area} from './bellwater-preview';
import {maps,startPoint,type Area as MapArea} from './bellwater-maps';
import {mapTile,blocked} from './world-map';

export type SavedWorldLocation={version:1;location:Location;area:Area;x:number;y:number};
export interface WorldLocationStorage {getItem(key:string):string|null;setItem(key:string,value:string):void}

export function worldLocationKey(campaignId:string,runId:string,visitId:string,location:Location){
 return `bellwater-location:v1:${campaignId}:${runId}:${visitId}:${location}`;
}

export function readWorldLocation(storage:Pick<WorldLocationStorage,'getItem'>,key:string,base:Preview):Preview{
 try{
  const raw=storage.getItem(key);if(!raw)return base;
  const saved=JSON.parse(raw) as Partial<SavedWorldLocation>;
  if(saved.version!==1||saved.location!==base.location||!saved.area||!(saved.area in maps))return base;
  const area=saved.area as MapArea,x=saved.x,y=saved.y;
  if(!Number.isInteger(x)||!Number.isInteger(y)||x!<0||x!>=28||y!<0||y!>=18||blocked(mapTile(maps[area],x!,y!)))return base;
  if(area!==base.location&&!(base.location==='landing'&&(area==='clinic'||area==='market')))return base;
  return {...base,area,position:{x:x!,y:y!},followers:Array.from({length:base.followers.length},()=>({x:x!,y:y!}))};
 }catch{return base;}
}

export function writeWorldLocation(storage:Pick<WorldLocationStorage,'setItem'>,key:string,state:Preview){
 const value:SavedWorldLocation={version:1,location:state.location,area:currentArea(state),x:state.position.x,y:state.position.y};
 storage.setItem(key,JSON.stringify(value));
}
