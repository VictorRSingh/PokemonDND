import {paintWorldTile} from './world-terrain';
import {WIDTH,HEIGHT,TILE,tileAt,visibleMarkers,currentArea,type Preview,type Area} from './bellwater-preview';
import {animationFrame,type ActorPose,type LoadedSprite,type LoadedSheet} from './bellwater-motion';

const T=TILE;
type Bounds={x:number;y:number;w:number;h:number};
const portraits=new WeakMap<HTMLImageElement,Bounds>();
function portraitBounds(img:HTMLImageElement):Bounds{
 const cached=portraits.get(img);if(cached)return cached;
 let bounds={x:0,y:0,w:img.naturalWidth,h:img.naturalHeight};
 try{
  const canvas=document.createElement('canvas');canvas.width=bounds.w;canvas.height=bounds.h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(ctx){ctx.drawImage(img,0,0);const {data}=ctx.getImageData(0,0,bounds.w,bounds.h);let left=bounds.w,top=bounds.h,right=-1,bottom=-1;
   for(let y=0;y<bounds.h;y++)for(let x=0;x<bounds.w;x++)if(data[(y*bounds.w+x)*4+3]>16){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
   if(right>=left&&bottom>=top)bounds={x:left,y:top,w:right-left+1,h:bottom-top+1};
  }
 }catch{/* Cross-origin portrait without CORS: preserve the original image as fallback. */}
 portraits.set(img,bounds);return bounds;
}
function rect(c:CanvasRenderingContext2D,color:string,x:number,y:number,w:number,h:number){c.fillStyle=color;c.fillRect(x,y,w,h);}
function terrain(c:CanvasRenderingContext2D,location:Area,x:number,y:number,tick:number){paintWorldTile(c,tileAt(location,x,y),location,x,y,tick);}
export function drawBellwater(c:CanvasRenderingContext2D,s:Preview,images:(HTMLImageElement|null)[],sprites:LoadedSprite[],poses:ActorPose[],now:number,reduced=false,npcs:Record<number,LoadedSheet|null>={}){
 const tick=reduced?0:Math.floor(now/250)%8;
 c.imageSmoothingEnabled=false;
 for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++)terrain(c,currentArea(s),x,y,tick);
 if(currentArea(s)==='landing'){
   for(const [x,kind] of [[12.5,'clinic'],[21.5,'market']] as const){
     const cx=x*T,y=5*T-5;
     rect(c,'#3a302d',cx-12,y-2,24,19);rect(c,'#fff0ca',cx-10,y,20,15);
     if(kind==='clinic'){rect(c,'#b63142',cx-2,y+2,5,11);rect(c,'#b63142',cx-6,y+5,13,5);}
     else{rect(c,'#274e6b',cx-6,y+5,12,8);rect(c,'#274e6b',cx-3,y+2,6,5);rect(c,'#fff0ca',cx-1,y+3,2,3);rect(c,'#d7b35e',cx-2,y+8,4,3);}
   }
 }
 if(currentArea(s)==='causeway'&&visibleMarkers(s).some(p=>p.key==='reed-wild')){
   c.strokeStyle='#e9ce77';c.lineWidth=1;c.setLineDash([3,2]);c.strokeRect(14*T,3*T,6*T,5*T);c.setLineDash([]);
 }
 for(const p of visibleMarkers(s)){
   const x=p.at.x*T,y=p.at.y*T;
   const npc=p.npc?npcs[p.npc.number]:null; if(npc?.image.complete&&npc.image.naturalWidth){const f=animationFrame(npc.durations,reduced?0:now);c.drawImage(npc.image,f*npc.width,0,npc.width,npc.height,x+8-npc.width/2,y+3-npc.height/2,npc.width,npc.height);} 
   const offset=npc?-17:0;rect(c,'#283e48',x+2,y+3+offset,12,11);rect(c,p.kind==='travel'||p.kind==='door'?'#9ccce1':p.kind==='discover-encounter'?'#f3b64f':'#e5d6a1',x+3,y+4+offset,10,8);
   c.fillStyle='#27333e';c.font='bold 8px monospace';c.textAlign='center';c.fillText(p.kind==='travel'||p.kind==='door'?'>':p.kind==='discover-encounter'?'!':'?',x+8,y+11+offset);
 }
 for(const i of poses.map((_,i)=>i).sort((a,b)=>poses[a].position.y-poses[b].position.y)){
   const pose=poses[i],p=pose.position,x=Math.round(p.x*T+8),y=Math.round(p.y*T+10);
   drawWorldPokemon(c,pose,images[i],sprites[i],now,reduced,i);
   if(i===0){rect(c,'#fff4b2',x-4,y-24,8,2);rect(c,'#fff4b2',x-2,y-22,4,2);}
 }
}

export function drawWorldPokemon(c:CanvasRenderingContext2D,pose:ActorPose,image:HTMLImageElement|null,sprite:LoadedSprite|undefined,now:number,reduced=false,i=0){
   const p=pose.position,x=Math.round(p.x*T+8),y=Math.round(p.y*T+10);
   rect(c,'#314f3c88',x-7,y+4,14,3);
   const sheet=pose.moving?(sprite?.walk??sprite?.idle):(sprite?.idle??sprite?.walk);
   if(sheet?.image.complete&&sheet.image.naturalWidth>=sheet.width){
     const rows=Math.floor(sheet.image.naturalHeight/sheet.height),columns=Math.floor(sheet.image.naturalWidth/sheet.width);
     const row=rows>=8?{down:0,right:2,up:4,left:6}[pose.direction]:0;
     const frame=Math.min(columns-1,animationFrame(sheet.durations,reduced&&!pose.moving?0:now+i*90));
     const scale=Math.min(24/sheet.width,26/sheet.height,1),w=sheet.width*scale,h=sheet.height*scale;
     c.drawImage(sheet.image,frame*sheet.width,row*sheet.height,sheet.width,sheet.height,x-w/2,y-h/2-7,w,h);
   }else if(image?.complete&&image?.naturalWidth){
     // Crop the transparent padding of the 96px portrait before scaling; never shrink its entire canvas to 32px.
     const crop=portraitBounds(image!);
     const scale=Math.min(24/crop.w,26/crop.h,1),w=Math.max(1,Math.round(crop.w*scale)),h=Math.max(1,Math.round(crop.h*scale));
     c.drawImage(image!,crop.x,crop.y,crop.w,crop.h,x-Math.floor(w/2),y+5-h,w,h);
   }
   else{rect(c,['#bf985d','#69a8bb','#75b889'][i%3],x-6,y-9,12,13);rect(c,'#233f37',x-3,y-6,2,2);}
}
