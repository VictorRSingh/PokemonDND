import {WIDTH,HEIGHT,worldMapInput,validateMapLinks,type Tile,type WorldMap,type WorldMarker,type Point} from './world-map';
import {bellwaterWorld} from '../engine/core/adventure';

export type Location='landing'|'causeway'|'tower';
export type Area=Location|'clinic'|'market';
const spawn:Record<Area,Point>={landing:{x:13,y:12},causeway:{x:3,y:10},tower:{x:13,y:14},clinic:{x:13,y:14},market:{x:13,y:14}};
const markers:Record<Area,WorldMarker[]>={
 landing:[{kind:'choose',key:'ask',label:'Talk to the ferrymaster',at:{x:13,y:8},npc:{name:'Ferrymaster',number:54}},
 {kind:'travel',key:'east',label:'Travel to Glass Causeway',at:{x:25,y:10}},
 {kind:'door',key:'clinic-door',label:'Enter healing centre',at:{x:12,y:7},target:'clinic',arrival:spawn.clinic},
 {kind:'door',key:'market-door',label:'Enter market',at:{x:21,y:7},target:'market',arrival:spawn.market}],
 causeway:[{kind:'travel',key:'west',label:'Return to Reed Landing',at:{x:2,y:10}},{kind:'choose',key:'survey',label:'Survey route markers',at:{x:15,y:10}},{kind:'discover-encounter',key:'reed-wild',label:'Explore wild reeds',at:{x:17,y:7}},{kind:'travel',key:'north',label:'Continue to Lantern Tower',at:{x:22,y:3}}],
 tower:[{kind:'travel',key:'south',label:'Return to Glass Causeway',at:{x:13,y:15}},{kind:'discover-encounter',key:'gate',label:'Investigate the tower entrance',at:{x:13,y:6},npc:{name:'Wild Bulbasaur',number:1}},{kind:'choose',key:'light',label:'Light the signal lamp',at:{x:11,y:7}},{kind:'choose',key:'report',label:'Signal that the crossing is open',at:{x:15,y:7}}],
 clinic:[{kind:'door',key:'exit-clinic',label:'Return to Reed Landing',at:{x:13,y:15},target:'landing',arrival:{x:12,y:8}},
 {kind:'service',key:'nurse',label:'Talk to Chansey',at:{x:13,y:6},npc:{name:'Chansey',number:113},service:'healing',dialogue:'Welcome, explorers! The healing centre will restore eligible party members when the campaign recovery rules are connected. This preview never changes saved HP.'}],
 market:[{kind:'door',key:'exit-market',label:'Return to Reed Landing',at:{x:13,y:15},target:'landing',arrival:{x:21,y:8}},
 {kind:'service',key:'merchant',label:'Talk to Kecleon',at:{x:13,y:6},npc:{name:'Kecleon',number:352},service:'market',dialogue:'Welcome to my market! Browse the display. Purchases and inventory changes will be handled by the campaign economy; no items or currency are granted in this preview.'}]
};
const names:Record<Area,string>={landing:'Reed Landing',causeway:'Glass Causeway',tower:'Lantern Tower',clinic:'Healing Centre',market:'Bellwater Market'};
function tile(area:Area,x:number,y:number):Tile{
 if(x===0||y===0||x===WIDTH-1||y===HEIGHT-1)return area==='clinic'||area==='market'?'wall':'tree';
 if(markers[area].some(m=>m.at.x===x&&m.at.y===y))return area==='clinic'||area==='market'?'floor':area==='landing'&&y===7?'door':'path';
 if(area==='clinic'||area==='market'){
   if(y===4&&x>=8&&x<=18||y===5&&x>=8&&x<=18&&x!==13)return 'counter';
   if((x===3||x===24)&&y>=3&&y<=10)return 'shelf';
   if(x>=10&&x<=16&&y>=9&&y<=15)return 'carpet';
   return 'floor';
 }
 if(area==='landing'){
   if(y>=14)return x>=11&&x<=15?'bridge':'water';
   if(x>=5&&x<=7&&y<=13)return y>=9&&y<=11?'bridge':'water';
   if((x>=10&&x<=15||x>=19&&x<=24)&&y>=2&&y<=6)return y<=4?'roof':'wall';
   if(y>=9&&y<=11||x>=11&&x<=15&&y>=7||x>=20&&x<=22&&y>=7&&y<=10)return 'path';
 }else if(area==='causeway'){
   if(x>=8&&x<=11)return y>=9&&y<=11?'bridge':'water';
   if(y>=9&&y<=11||x>=21&&x<=23&&y>=2&&y<=11)return 'path';
   if(x>=14&&x<=19&&y>=3&&y<=7)return 'reed';
 }else{
   if(x>=9&&x<=17&&y>=2&&y<=5)return y<=3?'roof':'wall';
   if(x>=11&&x<=15&&y>=6)return 'path';
   if(x>=4&&x<=7&&y>=3&&y<=14||x>=20&&x<=23&&y>=3&&y<=14)return 'water';
 }
 if((x*7+y*11)%13===0)return 'flower';
 if((x*13+y*7)%11===0)return 'tree';
 return 'grass';
}
export const maps=Object.fromEntries((Object.keys(names) as Area[]).map(id=>[id,worldMapInput.parse({version:1,id,name:names[id],scene:id==='clinic'||id==='market'?'landing':id,tiles:Array.from({length:HEIGHT},(_,y)=>Array.from({length:WIDTH},(_,x)=>tile(id,x,y))),spawn:spawn[id],markers:markers[id]})])) as Record<Area,WorldMap>;
validateMapLinks(Object.values(maps),bellwaterWorld.scenes,bellwaterWorld.region.connections);
export const locationNames=names;
export const startPoint=spawn;
export const points={landing:markers.landing,causeway:markers.causeway,tower:markers.tower};
