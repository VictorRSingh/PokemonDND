import type { AdventureView } from './adventure-view';
import { worldIntentToCommand } from './world-adventure-bridge';
import { bellwaterWorld } from '../engine/core/adventure';
import { projectRegionMap } from '../engine/core/region-map';
import {mapTile,blocked,type Point,type WorldMarker} from './world-map';
import {maps,locationNames,startPoint,type Location,type Area} from './bellwater-maps';
export {WIDTH,HEIGHT,TILE} from './world-map';
export type {Point,Tile} from './world-map';
export {points,locationNames,startPoint,maps} from './bellwater-maps';
export type {Location,Area} from './bellwater-maps';
export type Direction='up'|'down'|'left'|'right';
export type Preview={location:Location;area?:Area;position:Point;followers:Point[];direction:Direction;steps:number;revision:number;visited:Location[];message:string;asked:boolean;gate:boolean;availableKeys?:string[];dialogue?:{speaker:string;text:string;service?:'healing'|'market'}};
export type Interaction=WorldMarker;
export type PartyPokemon={id:string;name:string;number:number;level:number;hp:number;max:number};
export const party:PartyPokemon[]=[{id:'sample-eevee',name:'Eevee',number:133,level:5,hp:24,max:24},{id:'sample-squirtle',name:'Squirtle',number:7,level:5,hp:22,max:22},{id:'sample-bulbasaur',name:'Bulbasaur',number:1,level:5,hp:23,max:23}];
export const currentArea=(s:Preview)=>s.area??s.location;
export const tileAt=(area:Area,x:number,y:number)=>mapTile(maps[area],x,y);
export const walkable=(area:Area,x:number,y:number)=>!blocked(tileAt(area,x,y));
export function initialPreview():Preview{return {location:'landing',position:{...startPoint.landing},followers:[{x:13,y:13},{x:13,y:14}],direction:'up',steps:0,revision:0,visited:['landing'],message:'Welcome to Bellwater. Find the ferrymaster to learn about the missing signal.',asked:false,gate:false};}
export function resizeParty(s:Preview,count:number):Preview {return {...s,followers:Array.from({length:Math.max(0,Math.min(6,count)-1)},(_,i)=>s.followers[i]??s.position)};}
const delta:Record<Direction,Point>={up:{x:0,y:-1},down:{x:0,y:1},left:{x:-1,y:0},right:{x:1,y:0}};
export function movePreview(s:Preview,direction:Direction):Preview {
 const d=delta[direction],position={x:s.position.x+d.x,y:s.position.y+d.y};
 if(s.gate||s.dialogue||!walkable(currentArea(s),position.x,position.y))return {...s,direction};
 return {...s,direction,position,followers:[s.position,...s.followers].slice(0,s.followers.length),steps:s.steps+1};
}
export function visibleMarkers(s:Preview){return maps[currentArea(s)].markers.filter(p=>p.kind==="door"||p.kind==="service"||s.availableKeys===undefined||s.availableKeys.includes(p.key));}
export function nearby(s:Preview){return visibleMarkers(s).find(p=>Math.abs(p.at.x-s.position.x)+Math.abs(p.at.y-s.position.y)<=1);}
export function fixtureView(s:Preview):AdventureView{
 const def=bellwaterWorld,scene=def.scenes.find(x=>x.location===s.location)!;
 const locations=def.region.locations.map(l=>({...l,visited:s.visited.includes(l.key as Location)}));
 const connections=def.region.connections.map(c=>({key:c.key,origin:c.from,destination:c.to}));
 return {next:{campaignId:'00000000-0000-4000-8000-000000000001',revision:s.revision,state:s.gate?'discovered':'scene',capabilities:{manager:false,owner:false,player:true}},campaign:{name:'Preview',status:'active',startedAt:null,startState:'started',dmMode:'automated',playMode:'solo'},trainer:true,definitions:[],world:{runId:'00000000-0000-4000-8000-000000000002',visitId:'00000000-0000-4000-8000-000000000003',title:def.title,region:def.region.title,location:s.location,mode:'structured',status:'running',scene:scene.title,narrative:scene.narrative,actions:scene.choices.flatMap(c=>c.kind==='encounter'?[]:[{key:c.key,label:c.label,kind:c.kind}]),encounterChoices:scene.choices.flatMap(c=>c.kind==='encounter'?[{key:c.key,label:c.label}]:[]),map:projectRegionMap('landing',s.location,locations,connections),locations,connections,objectives:def.objectives.map(o=>({...o,status:'open'})),requests:[]},journal:[]};
}
export function interactPreview(s:Preview,commandId:string){
 const point=nearby(s);if(!point||s.gate||s.dialogue)return {state:s,command:null};
 if(point.kind==='door'){
  const area=point.target as Area,position={...point.arrival};
  return {command:null,state:{...s,area,position,followers:s.followers.map(()=>position),message:'Entered '+locationNames[area]+'.'}};
 }
 if(point.kind==='service')return {command:null,state:{...s,message:point.dialogue,dialogue:{speaker:point.npc?.name??point.label,text:point.dialogue,service:point.service}}};
 const command=worldIntentToCommand(fixtureView(s),{kind:point.kind,key:point.key},commandId);
 const revision=s.revision+1;
 if(point.kind==='travel'){
   const location=bellwaterWorld.region.connections.find(c=>c.key===point.key)!.to as Location;
   const position={...startPoint[location]};
   return {command,state:{...s,location,area:location,position,followers:s.followers.map(()=>position),revision,visited:[...new Set([...s.visited,location])],message:'Entered '+locationNames[location]+'.'}};
 }
 if(point.kind==='discover-encounter')return {command,state:{...s,gate:true,revision,message:point.key==='reed-wild'?'A wild Pokemon rustles in the reeds. Sandbox encounter discovered.':'A wild Bulbasaur blocks the tower entrance. Encounter request prepared; no live battle or rewards created.'}};
 const message=point.key==='light'?'The signal lamp is lit in this sandbox.':point.key==='report'?'The crossing is open in this sandbox.':point.key==='ask'?'The ferrymaster points out the spare wick kept inside the tower.':'The route marker is ready for a server-authoritative Investigation check. Preview only: no roll or reward granted.';
 return {command,state:{...s,revision,asked:s.asked||point.key==='ask',message,dialogue:{speaker:point.npc?.name??'Route marker',text:message}}};
}
export function closeDialogue(s:Preview):Preview{return {...s,dialogue:undefined};}
