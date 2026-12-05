import { useCallback,useEffect,useRef,useState } from 'react';
import type { ReactNode } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import {FaMap,FaPaw,FaBook,FaTimes,FaCompass} from 'react-icons/fa';
import { initialPreview,interactPreview,nearby,party,locationNames,currentArea,resizeParty,closeDialogue,WIDTH,HEIGHT,TILE,type Direction,type PartyPokemon,type Preview } from '@/lib/bellwater-preview';
import {beginStep,sampleMotion,stepComplete,directionBetween,interpolatePosition,MULTIPLAYER_STEP_MS,REMOTE_STEP_MS,type MotionStep,type ActorFacing,type SpriteAsset,type LoadedSprite,type SheetAsset} from '@/lib/bellwater-motion';
import { drawBellwater,drawWorldPokemon } from '@/lib/bellwater-canvas';
import styles from '@/styles/world-preview.module.css';
import WorldRosterPicker from './WorldRosterPicker';
import type {AdventureView} from '@/lib/adventure-view';
import type {AdventureCommand} from '@/lib/adventure-input';
import {initialLiveWorld,projectLiveWorld,liveMarkerCommand,type WorldPresence} from '@/lib/bellwater-live';
import {readWorldLocation,writeWorldLocation,worldLocationKey} from '@/lib/bellwater-location';
import {worldRenderIndices} from '@/lib/world-render';

const sprite=(number:number)=>'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/'+number+'.png';
const emptySprites:SpriteAsset[]=[]; const emptyNpcs:Record<number,SheetAsset|null>={};
export default function WorldPreview({sprites=emptySprites,npcs=emptyNpcs,live,activityPanel}:{sprites?:SpriteAsset[];npcs?:Record<number,SheetAsset|null>;activityPanel?:ReactNode;live?:{view:AdventureView;members:PartyPokemon[];busy:boolean;multiplayer?:boolean;presence?:WorldPresence|null;canHeal?:boolean;onHeal?:()=>void;onShop?:()=>void;onCommand:(command:AdventureCommand)=>Promise<void>;onMove?:(direction:Direction)=>Promise<WorldPresence>;onDoor?:(key:string)=>Promise<WorldPresence>}}){
 const [state,setState]=useState(()=>live?initialLiveWorld(live.view,live.members.length):initialPreview()),[log,setLog]=useState<string[]>(['Entered Reed Landing.']),[command,setCommand]=useState<string|null>(null),[panel,setPanel]=useState<'party'|'map'|'journal'>('party');
 const [locationReady,setLocationReady]=useState(!live||!!live.multiplayer);
 const [sampleMembers,setMembers]=useState<PartyPokemon[]>(party),[rosterName,setRosterName]=useState("Sample party"),[picker,setPicker]=useState(false);
 const [panelOpen,setPanelOpen]=useState(false),[stick,setStick]=useState({x:0,y:0});
 const stickPointer=useRef<number|null>(null);
 const members=live?.members??sampleMembers;const liveRef=useRef(live);liveRef.current=live;
 const locationScope=live&&!live.multiplayer&&live.view.world?worldLocationKey(live.view.next.campaignId,live.view.world.runId,live.view.world.visitId,live.view.world.location as Preview['location']):null;
 const canvas=useRef<HTMLCanvasElement>(null),minimap=useRef<HTMLCanvasElement>(null),stateRef=useRef(state);
 const step=useRef<MotionStep|null>(null),facing=useRef<ActorFacing>(['up','up','up']);
 const held=useRef(new Map<string,Direction>()),queue=useRef<Direction[]>([]),pendingInteraction=useRef(false);
 const movePending=useRef(false),moveAck=useRef<WorldPresence|null>(null),lastMoveStarted=useRef(-Infinity);
 const tap=useCallback((d:Direction)=>{if(!liveRef.current?.busy&&!stateRef.current.gate&&!stateRef.current.dialogue&&queue.current.length<4)queue.current.push(d);},[]);
 const press=useCallback((key:string,d:Direction)=>{if(held.current.has(key))return;held.current.set(key,d);tap(d);},[tap]);
 const release=useCallback((key:string)=>{held.current.delete(key);},[]);
 const clear=useCallback(()=>{held.current.clear();queue.current=[];stickPointer.current=null;setStick({x:0,y:0});},[]);
 useEffect(()=>{if(live?.busy){clear();pendingInteraction.current=false;step.current=null;}},[live?.busy,clear]);
 useEffect(()=>{
   if(!live)return;clear();step.current=null;pendingInteraction.current=false;
   const next=projectLiveWorld(live.view,stateRef.current,live.members.length,false);stateRef.current=next;setState(next);
 },[live?.view,live?.members,clear]);
 useEffect(()=>{
   if(!live||live.multiplayer||!locationScope)return;
   setLocationReady(false);
   const base=projectLiveWorld(live.view,stateRef.current,live.members.length,false);
   let next=base;
   try{next=readWorldLocation(window.localStorage,locationScope,base);}catch{/* Storage can be disabled by the browser. */}
   stateRef.current=next;setState(next);setLocationReady(true);
 },[locationScope]);
 useEffect(()=>{
   if(!live||live.multiplayer||!locationScope||!locationReady)return;
   try{writeWorldLocation(window.localStorage,locationScope,state);}catch{/* Map play continues when storage is unavailable. */}
 },[live?.multiplayer,locationScope,locationReady,state]);
 useEffect(()=>{if(!live?.presence||movePending.current||step.current)return;const p=live.presence.self;const next={...stateRef.current,location:(p.area==='clinic'||p.area==='market'?stateRef.current.location:p.area) as Preview['location'],area:p.area,position:{x:p.x,y:p.y},followers:live.multiplayer?[]:Array.from({length:Math.max(0,live.members.length-1)},()=>({x:p.x,y:p.y}))};stateRef.current=next;setState(next);},[live?.presence?.self.sequence,live?.presence?.self.area,live?.members.length,live?.multiplayer]);
 const performInteraction=useCallback(()=>{
   const session=liveRef.current;
   if(session){
     if(session.busy||stateRef.current.gate)return;
     const marker=nearby(stateRef.current);
     if(session.multiplayer){
       if(marker?.kind==='door'&&session.onDoor){void session.onDoor(marker.key).then(p=>{if(liveRef.current){const self=p.self,next={...stateRef.current,area:self.area,position:{x:self.x,y:self.y},dialogue:undefined};stateRef.current=next;setState(next);}}).catch(()=>{});return;}
       if(marker&&marker.kind!=='door'&&marker.kind!=='service'&&!session.view.next.capabilities.manager){
         const next={...stateRef.current,dialogue:{speaker:marker.label,text:'The host controls shared travel and adventure interactions.'}};stateRef.current=next;setState(next);return;
       }
     }
     if(marker&&marker.kind!=='door'&&marker.kind!=='service'){
       try{const command=liveMarkerCommand(session.view,stateRef.current,crypto.randomUUID());if(command)void session.onCommand(command);}catch{/* A stale action must be refreshed. */}
       return;
     }
   }
   const result=interactPreview(stateRef.current,crypto.randomUUID());
   if(result.state===stateRef.current)return;
   if(currentArea(result.state)!==currentArea(stateRef.current))facing.current=['up','up','up'];
   stateRef.current=result.state;setState(result.state);if(result.command)setCommand(JSON.stringify(result.command,null,2));setLog(l=>[...l,result.state.message].slice(-8));
 },[]);
 const dismiss=useCallback(()=>{const next=closeDialogue(stateRef.current);stateRef.current=next;setState(next);},[]);
 const interact=useCallback(()=>{clear();if(stateRef.current.dialogue){dismiss();return;}if(step.current||movePending.current)pendingInteraction.current=true;else performInteraction();},[clear,performInteraction,dismiss]);
 const reset=()=>{clear();step.current=null;pendingInteraction.current=false;facing.current=['up','up','up'];const next=resizeParty(initialPreview(),members.length);stateRef.current=next;setState(next);setCommand(null);setLog(['Entered Reed Landing.']);};
 const applyParty=(chosen:PartyPokemon[],name:string)=>{clear();step.current=null;pendingInteraction.current=false;facing.current=chosen.map(()=>stateRef.current.direction);const next=resizeParty(stateRef.current,chosen.length);stateRef.current=next;setState(next);setMembers(chosen);setRosterName(name);setPicker(false);};
 useEffect(()=>{
   const imgs=members.map(p=>{const image=new Image();image.crossOrigin='anonymous';image.onerror=()=>{if(image.crossOrigin!==null){image.crossOrigin=null;image.src=sprite(p.number);}};image.src=sprite(p.number);return image;});
   const load=(asset:SheetAsset|null)=>{if(!asset)return null;const image=new Image();image.src=asset.src;return {...asset,image};};
   const loaded:LoadedSprite[]=members.map(p=>{const s=sprites[[133,7,1,4].indexOf(p.number)];return {walk:load(s?.walk??null),idle:load(s?.idle??null)};});
   const remoteAssets=new Map<number,{image:HTMLImageElement;sheet:LoadedSprite}>();
   const remoteMotion=new Map<string,{area:string;from:{x:number;y:number};to:{x:number;y:number};start:number;direction:Direction}>();
   const getRemote=(number:number)=>{let a=remoteAssets.get(number);if(!a){const image=new Image();image.crossOrigin='anonymous';image.onerror=()=>{if(image.crossOrigin!==null){image.crossOrigin=null;image.src=sprite(number);}};image.src=sprite(number);const s=sprites[[133,7,1,4].indexOf(number)];a={image,sheet:{walk:load(s?.walk??null),idle:load(s?.idle??null)}};remoteAssets.set(number,a);}return a;};
   const loadedNpcs=Object.fromEntries(Object.entries(npcs).map(([key,value])=>[key,load(value)]));
   const ctx=canvas.current?.getContext('2d');if(!ctx)return;
   const mini=minimap.current?.getContext('2d'),reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
   let raf=0;
   const draw=(now:number)=>{
     const active=step.current;
     if(active&&stepComplete(active,now)){
       const poses=sampleMotion(stateRef.current,active,now,facing.current);
       facing.current=poses.map(p=>p.direction) as ActorFacing;
       stateRef.current=active.to;setState(active.to);step.current=null;
       if(moveAck.current){const self=moveAck.current.self;moveAck.current=null;const next={...stateRef.current,area:self.area,position:{x:self.x,y:self.y}};stateRef.current=next;setState(next);}
     }
     if(!step.current&&!movePending.current&&pendingInteraction.current){pendingInteraction.current=false;performInteraction();}
     const liveSession=liveRef.current;
     if(!step.current&&!movePending.current&&!liveSession?.busy&&!stateRef.current.gate&&!stateRef.current.dialogue&&(!liveSession?.multiplayer||now-lastMoveStarted.current>=MULTIPLAYER_STEP_MS)){
       const direction=queue.current.shift()??Array.from(held.current.values()).at(-1);
       if(direction){
         const nextStep=beginStep(stateRef.current,direction,now,liveSession?.multiplayer?MULTIPLAYER_STEP_MS:undefined);step.current=nextStep;
         if(!nextStep)facing.current[0]=direction;
         else if(liveSession?.multiplayer&&liveSession.onMove){
           // Overlap the round trip with the full multiplayer walking interval. The server
           // still authorizes every tile; never send another step before its reply.
           movePending.current=true;lastMoveStarted.current=now;
           void liveSession.onMove(direction).then(p=>{
             if(step.current===nextStep){moveAck.current=p;}
             else {const self=p.self,next={...stateRef.current,area:self.area,position:{x:self.x,y:self.y}};stateRef.current=next;setState(next);}
           }).catch(()=>{
             queue.current=[];held.current.clear();pendingInteraction.current=false;step.current=null;moveAck.current=null;
             const presence=liveRef.current?.presence?.self;
             const next={...nextStep.from,area:presence?.area??nextStep.from.area,position:presence?{x:presence.x,y:presence.y}:nextStep.from.position};
             stateRef.current=next;setState(next);
           }).finally(()=>{movePending.current=false;});
         }
       }
     }
     const poses=sampleMotion(stateRef.current,step.current,now,facing.current);
     const session=liveRef.current,indices=worldRenderIndices(session?.members??members,!!session?.multiplayer,session?.presence?.self.pokemonId);
     const localImages=indices.map(index=>imgs[index]).filter(Boolean);
     const localSprites=indices.map(index=>loaded[index]).filter(Boolean);
     const localPoses=indices.map(index=>poses[index]).filter(Boolean);
     drawBellwater(ctx,stateRef.current,localImages,localSprites,localPoses,now,reduced.matches,loadedNpcs);
     const peers=liveRef.current?.multiplayer?liveRef.current.presence?.players.filter(p=>!p.own&&p.area===currentArea(stateRef.current))??[]:[];
     for(const key of remoteMotion.keys())if(!peers.some(p=>p.memberId===key))remoteMotion.delete(key);
     for(const peer of peers){let m=remoteMotion.get(peer.memberId);const target={x:peer.x,y:peer.y};
       if(!m||m.area!==peer.area){m={area:peer.area,from:target,to:target,start:now,direction:'down'};remoteMotion.set(peer.memberId,m);}
       else if(m.to.x!==target.x||m.to.y!==target.y){
         // Retarget from the actual rendered position, not the previous destination.
         const from=reduced.matches?m.to:interpolatePosition(m.from,m.to,now-m.start,REMOTE_STEP_MS);
         m={area:peer.area,from,to:target,start:now,direction:directionBetween(m.to,target,m.direction)};remoteMotion.set(peer.memberId,m);
       }
       const progress=reduced.matches?1:Math.min(1,(now-m.start)/REMOTE_STEP_MS);const position={x:m.from.x+(m.to.x-m.from.x)*progress,y:m.from.y+(m.to.y-m.from.y)*progress};const a=getRemote(peer.number);
       drawWorldPokemon(ctx,{position,direction:m.direction,moving:progress<1&&(m.from.x!==m.to.x||m.from.y!==m.to.y)},a.image,a.sheet,now,reduced.matches);
     }
     if(mini&&canvas.current){mini.imageSmoothingEnabled=false;mini.drawImage(canvas.current,0,0,WIDTH*4,HEIGHT*4);const p=poses[0].position;mini.fillStyle='#fff3a8';mini.fillRect(Math.round(p.x*4),Math.round(p.y*4),4,4);}
     raf=window.requestAnimationFrame(draw);
   };
   raf=window.requestAnimationFrame(draw);
   return()=>window.cancelAnimationFrame(raf);
 },[sprites,npcs,members,performInteraction]);
 useEffect(()=>{
   const dirs:Record<string,Direction>={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'};
   const down=(e:KeyboardEvent)=>{
     if(picker||panelOpen||liveRef.current?.busy||document.querySelector('dialog[open]'))return;
     if(e.altKey||e.ctrlKey||e.metaKey||['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement)?.tagName))return;
     const key=e.key.length===1?e.key.toLowerCase():e.key,d=dirs[key];
     if(d){e.preventDefault();if(!e.repeat)press(key,d);}
     if(key==='e'&&!e.repeat){e.preventDefault();interact();}
   };
   const up=(e:KeyboardEvent)=>release(e.key.length===1?e.key.toLowerCase():e.key);
   const visibility=()=>{if(document.hidden)clear();};
   window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',visibility);
   return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',visibility);clear();};
 },[press,release,clear,interact,picker,panelOpen]);
 const action=nearby(state);
 const blocked=state.gate||!!state.dialogue||picker||!!live?.busy||panelOpen||!locationReady;
 function moveStick(e:React.PointerEvent<HTMLButtonElement>){
  if(blocked||stickPointer.current!==e.pointerId)return;
  const r=e.currentTarget.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,dist=Math.hypot(dx,dy),scale=dist?Math.min(1,26/dist):1,key='stick:'+e.pointerId;
  setStick({x:dx*scale,y:dy*scale});
  if(dist<10){release(key);queue.current=[];return;}
  const direction:Direction=Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up';
  if(held.current.get(key)!==direction){release(key);queue.current=[];press(key,direction);}
 }
 function stopStick(e:React.PointerEvent<HTMLButtonElement>){if(stickPointer.current!==e.pointerId)return;release('stick:'+e.pointerId);queue.current=[];stickPointer.current=null;setStick({x:0,y:0});}
 function openPanel(p:'party'|'map'|'journal'){clear();setPanel(p);setPanelOpen(true);}

 const dialoguePanel=state.dialogue&&<section className={styles.dialogue+(live?" "+styles.dockedDialogue:"")} aria-label="Pokemon dialogue"><strong className={styles.dialogueSpeaker}>{state.dialogue.speaker}</strong><p>{state.dialogue.service==='healing'&&live?.canHeal?'Chansey can restore the HP of your travelling party.':state.dialogue.service==='market'&&live?.onShop?'Welcome! Take a look at my supplies.':state.dialogue.text}</p><div className={styles.dialogueActions}>{state.dialogue.service==='healing'&&live?.canHeal&&<button disabled={live.busy} onClick={()=>{live.onHeal?.();dismiss();}}>Heal party</button>}{state.dialogue.service==='market'&&live?.onShop&&<button disabled={live.busy} onClick={()=>{dismiss();live.onShop?.();}}>Browse market</button>}{state.dialogue.service==='market'&&!live?.onShop&&<div className={styles.stock}><span>Oran Berry</span><span>Pecha Berry</span><span>Reviver Seed</span><small>Display only - prices and stock not enabled.</small></div>}<button onClick={dismiss}>{state.dialogue.service&&live?"Close (E)":"Continue (E)"}</button></div></section>;
 return <div className={styles.shell+(live?' '+styles.liveWorld:'')}>
   <Head><title>Bellwater - 2D World Preview</title></Head>
   <header className={live?styles.playHeader:styles.header}><div><small>{live?"CAMPAIGN WORLD / SAVED QUESTS":"DEVELOPMENT PREVIEW / NO SAVED PROGRESS"}</small><h1>Bellwater <span> / {locationNames[currentArea(state)]}</span></h1><p>{live?.view.world?.title??"Bellwater: Marsh Expedition"}</p></div>{live?<div className={styles.worldTabs}><button aria-label="Party panel" onClick={()=>openPanel('party')}><FaPaw/> Party</button><button aria-label="Map panel" onClick={()=>openPanel('map')}><FaMap/> Map</button><button aria-label="Journal panel" onClick={()=>openPanel('journal')}><FaBook/> Quests</button></div>:<Link href="/campaigns">Back to adventures</Link>}</header>
   <div className={styles.layout}>
     <main className={styles.world}>
   <div className={styles.mapframe}>
         <canvas ref={canvas} width={WIDTH*TILE} height={HEIGHT*TILE} aria-label={'Pixel-art map of '+locationNames[currentArea(state)]} />
         {live?.multiplayer&&live.presence?.players.filter(p=>!p.own&&p.area===currentArea(state)).map(p=><div key={p.memberId} className={styles.remotePokemon} style={{left:`${(p.x+.5)/WIDTH*100}%`,top:`${(p.y+.8)/HEIGHT*100}%`}} aria-label={`${p.player}: ${p.pokemon}`}><span>{p.player} · {p.pokemon}</span></div>)}
         <div className={styles.quest}><b>Current quest</b><span>{live?(live.view.world?.objectives.find(o=>o.required&&o.status==='open')?.title??'Required objectives complete'):'Restore the signal lamp'}</span><small>{live?(live.view.next.state==='completed'?'Adventure complete':live.view.world?.scene):state.asked?'Find the tower and investigate its entrance.':'Talk to the ferrymaster at the question marker.'}</small></div>
                  {currentArea(state)==='landing'&&<><span className={styles.buildingLabel} style={{left:'44.64%',top:'35.5%'}}>Healing Centre</span><span className={styles.buildingLabel} style={{left:'76.79%',top:'35.5%'}}>Market</span></>}
         {currentArea(state)==='causeway'&&(!state.availableKeys||state.availableKeys.includes('reed-wild'))&&<span className={styles.buildingLabel} style={{left:'60.7%',top:'16.5%'}}>Wild reeds</span>}
         <div className={styles.position}>{locationNames[currentArea(state)]} / {state.position.x}, {state.position.y}</div>
         {live&&activityPanel}
         {live&&dialoguePanel}
       </div>
       <div className={styles.message} role="status"><b>{state.gate?(live?(live.view.next.state==='completed'?'Adventure complete':live.view.next.state==='paused'?'Campaign paused':'Saved encounter or adventure status'):'Encounter discovered'):action?'Interaction available':'Exploration'}</b><p>{live&&state.dialogue?"Talking to "+state.dialogue.speaker:state.message.includes("no items or currency are granted in this preview")&&live?"Welcome to Bellwater Market.":state.message}</p></div>
       {!live&&dialoguePanel}
       <div className={styles.controls}>
         {live?<div className={styles.joystickWrap}><button type="button" className={styles.joystick} aria-label="Movement joystick" disabled={blocked} onPointerDown={e=>{if(e.button!==0||blocked)return;stickPointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);moveStick(e)}} onPointerMove={moveStick} onPointerUp={stopStick} onPointerCancel={stopStick} onLostPointerCapture={stopStick}><span className={styles.joyUp}>?</span><span className={styles.joyLeft}>?</span><span className={styles.joyRight}>?</span><span className={styles.joyDown}>?</span><span className={styles.joyKnob} style={{transform:`translate(${stick.x}px,${stick.y}px)`}}/></button><small>Drag to move</small></div>:<div className={styles.dpad} aria-label="Movement controls">{(['up','left','down','right'] as Direction[]).map(d=><button key={d} className={styles[d]} aria-label={'Move '+d} disabled={blocked} onPointerDown={e=>{if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);press("pointer:"+e.pointerId,d);}} onPointerUp={e=>release("pointer:"+e.pointerId)} onPointerCancel={e=>release("pointer:"+e.pointerId)} onLostPointerCapture={e=>release("pointer:"+e.pointerId)} onClick={e=>{if(e.detail===0)tap(d);}}>{{up:'\u2191',down:'\u2193',left:'\u2190',right:'\u2192'}[d]}</button>)}</div>}
         <div className={styles.controlInfo} hidden={!!live&&!!state.dialogue}><p>WASD / Arrow keys · E to interact</p><button className={styles.action} disabled={(!action&&!state.dialogue)||state.gate||picker||panelOpen||live?.busy} onClick={interact}>{state.dialogue?'Continue':action?.label??'Move near a marker'} (E)</button></div>
       </div>
     </main>
     <aside className={styles.sidebar+(live?' '+styles.livePanel:'')} data-open={live?panelOpen:undefined}>{live&&<div className={styles.panelTop}><strong>Adventure menu</strong><button aria-label="Close world panel" onClick={()=>setPanelOpen(false)}><FaTimes/></button></div>}
       <button className={styles.minimap} onClick={()=>live?openPanel('map'):setPanel('map')} aria-label="Open region map"><canvas ref={minimap} width={WIDTH*4} height={HEIGHT*4} aria-label="Current area minimap"/><span>Area map / {locationNames[currentArea(state)]}</span></button>
       <nav className={styles.tabs} aria-label="World panels">{(['party','map','journal'] as const).map(p=><button key={p} aria-pressed={panel===p} onClick={()=>setPanel(p)}>{p[0].toUpperCase()+p.slice(1)}</button>)}</nav>
       {panel==='party'&&<section><h2>Travelling party <small>{members.length} / 6</small></h2>{members.map((p,i)=><article key={p.id} className={styles.member}><img src={sprite(p.number)} alt={p.name}/><div><strong>{p.name} {i===0&&<small>Leader</small>}</strong><span>Lv. {p.level} · HP {p.hp}/{p.max}</span><progress value={p.hp} max={p.max}/></div></article>)}<p className={styles.note}>{live?live.view.campaign.name+' - saved roster snapshot':rosterName+' - read-only preview'}. No trainer avatar.</p>{!live&&<button className={styles.rosterButton} onClick={()=>{clear();setPicker(true);}}>Choose campaign party</button>}</section>}
       {panel==='map'&&<section><h2>Bellwater region</h2>{(['landing','causeway','tower'] as const).map(loc=><div className={styles.region} key={loc} data-current={loc===state.location}>{locationNames[loc]}<small>{loc===state.location?'You are here':state.visited.includes(loc)?'Visited':'Not visited'}</small></div>)}</section>}
       {panel==='journal'&&<section><h2>{live?"Quests & journal":"Local journal"}</h2>{live&&live.view.world?.objectives.map(o=><div key={o.key} className={styles.entry}><strong>{o.status==='completed'?'?':'?'} {o.title}</strong><small> {o.required?'Required':'Optional'}</small></div>)}{(live?live.view.journal.map(e=>e.message):log).map((line,i)=><p className={styles.entry} key={i}>{line}</p>)}</section>}
       <div className={styles.footer}><b>{state.steps} steps</b>{!live&&<button onClick={reset}>Reset preview</button>}</div>
     </aside>
   </div>
   {!live&&picker&&<WorldRosterPicker onApply={applyParty} onSample={()=>applyParty(party,"Sample party")} onClose={()=>setPicker(false)}/>}
   {!live&&command&&<details className={styles.debug}><summary>Inspect latest DND command (local fixture, not submitted)</summary><pre>{command}</pre></details>}
   <p className={live?styles.liveCredits:styles.note}>Prototype terrain: original placeholder pixel art. Eevee, Squirtle, Bulbasaur and Charmander walk/idle sheets: SpriteCollab, pinned local sample with preserved contributor credits; private evaluation only. PokeAPI portraits and fallback sprites remain unchanged. No PMDM engine code or asset pack incorporated; Multiplayer and final art are not enabled.</p>
 </div>;
}
