import type {Tile} from './world-map';
type VisualTile=Tile|'stone'|'hazard';
type Surface=Pick<CanvasRenderingContext2D,'fillStyle'|'fillRect'>;
const T=16;
function rect(c:Surface,color:string,x:number,y:number,w:number,h:number){c.fillStyle=color;c.fillRect(x,y,w,h);}
export function paintWorldTile(c:Surface,t:VisualTile,location:string,x:number,y:number,tick:number){
 const a=x*T,b=y*T,n=((x*37+y*17)%7+7)%7;
 rect(c,n%3===0?'#6da04d':'#63974a',a,b,T,T);
 if(t==='floor'||t==='carpet'||t==='counter'||t==='shelf'){
   rect(c,'#bca47e',a,b,16,16);rect(c,'#d8c19a',a+1,b+1,14,6);rect(c,'#9b8264',a,b+7,16,1);rect(c,'#cbb18b',a+1,b+9,14,6);
   if(t==='carpet'){rect(c,location==='clinic'?'#679ca8':'#a16a52',a,b,16,16);rect(c,'#e4c79a',a+2,b+2,12,1);rect(c,'#e4c79a',a+2,b+13,12,1);rect(c,'#8ccebd',a+7,b+6,2,3);}
   if(t==='counter'||t==='shelf'){rect(c,'#624835',a+1,b+3,14,13);rect(c,'#ba8e58',a,b,16,7);rect(c,'#e3c090',a+1,b+1,14,2);rect(c,'#d3b079',a+3,b+9,10,3);if(t==='shelf'){rect(c,'#6f9fa8',a+3,b+2,4,5);rect(c,'#e0b66a',a+9,b+2,4,5);}}
   return;
 }
 if(t==='door'){rect(c,'#d2be9c',a,b,16,16);rect(c,'#615147',a+2,b+1,12,11);rect(c,'#87b8ce',a+4,b+2,8,8);rect(c,'#edce8b',a+10,b+7,1,2);return;}
 if(t==='grass'||t==='flower'||t==='reed'){rect(c,'#487c3c',a+2+n,b+3,2,2);rect(c,'#89b95c',a+10,b+11,3,1);}
 if(t==='stone'){rect(c,'#888d83',a,b,T,T);rect(c,'#aab0a2',a+1,b+1,6,6);rect(c,'#979f93',a+8,b+8,7,7);rect(c,'#687568',a,b+7,T,1);return;}
 if(t==='hazard'){rect(c,'#8a5238',a,b,T,T);rect(c,'#d68843',a+2,b+3,8,2);rect(c,'#e3ad56',a+9,b+11,4,2);return;}
 if(t==='path'){
   rect(c,'#c6ad8a',a,b,T,T);rect(c,'#e0c7a2',a+1,b+1,6,6);rect(c,'#d5ba94',a+8,b+8,7,7);rect(c,'#b29878',a,b+7,T,1);
 }
 if(t==='water'){
   rect(c,'#237e9b',a,b,T,T);rect(c,'#39a9bf',a+(n+tick)%8,b+4,7,1);rect(c,'#72cbd2',a+(n+tick*2)%10,b+11,4,1);if(n===2){rect(c,'#3c9b69',a+4,b+6,5,4);rect(c,'#8aca75',a+5,b+6,3,1);}return;
 }
 if(t==='bridge'){rect(c,'#82634a',a,b,T,T);rect(c,'#c19661',a+1,b+1,T-2,6);rect(c,'#cda06b',a+1,b+8,T-2,6);rect(c,'#6a503e',a,b,1,T);}
 if(t==='tree'){
   rect(c,'#345c38',a+5,b+9,7,7);rect(c,'#674f38',a+7,b+11,3,5);
   rect(c,'#315f36',a+1,b+3,14,10);rect(c,'#427b3b',a+3,b+1,10,11);rect(c,'#6ca548',a+4,b+2,6,5);rect(c,'#8cba55',a+6,b+1,3,2);
 }
 if(t==='roof'){const red=location==='landing'&&x<18;rect(c,red?'#a64e58':'#4a638d',a,b,T,T);rect(c,red?'#d56f6c':'#7997bc',a+1,b+1,14,5);rect(c,'#26394d',a,b+13,T,3);}
 if(t==='wall'){rect(c,'#d5b68c',a,b,T,T);rect(c,'#75533c',a,b,2,T);rect(c,'#75533c',a,b+13,T,3);if(n%2===0){rect(c,'#72513e',a+4,b+3,8,8);rect(c,'#a6d7dc',a+5,b+4,6,5);}}
 if(t==='flower'){rect(c,'#edc769',a+4,b+5,3,3);rect(c,'#f0a7b5',a+9,b+9,3,3);rect(c,'#eae3c8',a+6,b+11,2,2);}
 if(t==='reed'){for(let i=1;i<15;i+=4){rect(c,'#407b37',a+i,b+4,2,11);rect(c,'#a3ba50',a+i+1,b+2,1,8);}}
}

// The scene influences art, never the server's terrain, movement cost or cover.
export function battleVisualTile(terrain:string,area:string|undefined,col:number,row:number,columns:number):VisualTile{
 if(terrain==='water')return 'water';
 if(terrain==='wall')return 'wall';
 if(terrain==='blocked')return 'tree';
 if(terrain==='hazard')return 'hazard';
 if(terrain==='difficult')return area==='causeway'?'reed':'stone';
 const path=Math.abs(col-Math.floor(columns/2))<=1;
 if(path)return area==='tower'?'stone':'path';
 if((col*7+row*11)%17===0)return 'flower';
 return 'grass';
}
const textureCache=new Map<string,string>();
export function battleTileTexture(terrain:string,area:string|undefined,col:number,row:number,columns:number):string{
 const tile=battleVisualTile(terrain,area,col,row,columns),n=((col*37+row*17)%7+7)%7,key=tile+':'+n;
 const cached=textureCache.get(key);if(cached)return cached;
 // Use exactly the overworld painter, recording its original pixel rectangles.
 const parts:string[]=[];
 const surface:Surface={fillStyle:'#000000',fillRect(x,y,w,h){parts.push('<rect x="'+(x-col*T)+'" y="'+(y-row*T)+'" width="'+w+'" height="'+h+'" fill="'+this.fillStyle+'"/>');}};
 paintWorldTile(surface,tile,area??'tower',col,row,0);
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">'+parts.join('')+'</svg>';
 const result='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
 textureCache.set(key,result);return result;
}
