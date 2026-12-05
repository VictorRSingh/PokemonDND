import {movePreview,type Direction,type Point,type Preview} from './bellwater-preview';

export const STEP_MS=150;
export const MULTIPLAYER_STEP_MS=175;
export const PRESENCE_POLL_MS=175;
export const REMOTE_STEP_MS=190;
export function interpolatePosition(from:Point,to:Point,elapsed:number,duration:number):Point {
 const t=Math.max(0,Math.min(1,elapsed/duration));
 return {x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t};
}
export type MotionStep={from:Preview;to:Preview;started:number;duration?:number};
export type ActorPose={position:Point;direction:Direction;moving:boolean};
export type ActorFacing=Direction[];

export function beginStep(state:Preview,direction:Direction,now:number,duration=STEP_MS):MotionStep|null {
 const to=movePreview(state,direction);
 return to.steps===state.steps?null:{from:state,to,started:now,duration};
}

export function directionBetween(a:Point,b:Point,fallback:Direction):Direction {
 const dx=b.x-a.x,dy=b.y-a.y;
 return dx>0?'right':dx<0?'left':dy>0?'down':dy<0?'up':fallback;
}

export function sampleMotion(state:Preview,step:MotionStep|null,now:number,facing:ActorFacing):ActorPose[] {
 const from=step?[step.from.position,...step.from.followers]:[state.position,...state.followers];
 const to=step?[step.to.position,...step.to.followers]:from;
 const progress=step?Math.max(0,Math.min(1,(now-step.started)/(step.duration??STEP_MS))):0;
 return from.map((p,i)=>{
   const q=to[i],moving=!!step&&(p.x!==q.x||p.y!==q.y);
   return {position:{x:p.x+(q.x-p.x)*progress,y:p.y+(q.y-p.y)*progress},direction:directionBetween(p,q,facing[i]??state.direction),moving};
 });
}

/** Advance only a collision-validated step. A stalled frame cannot skip tiles. */
export function stepComplete(step:MotionStep,now:number){return now-step.started>=(step.duration??STEP_MS);}

export function animationFrame(durations:readonly number[],elapsedMs:number):number {
 const total=durations.reduce((sum,value)=>sum+value,0);
 if(total<=0)return 0;
 let tick=((elapsedMs*60/1000)%total+total)%total;
 for(let i=0;i<durations.length;i++){if(tick<durations[i])return i;tick-=durations[i];}
 return 0;
}

export type SheetAsset={src:string;width:number;height:number;durations:number[]};
export type SpriteAsset={walk:SheetAsset|null;idle:SheetAsset|null};
export type LoadedSheet=SheetAsset & {image:HTMLImageElement};
export type LoadedSprite={walk:LoadedSheet|null;idle:LoadedSheet|null};
