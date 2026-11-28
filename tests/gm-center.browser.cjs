const viewports=require('./ux-viewports.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const wp=require('next/dist/compiled/webpack/webpack');wp.init();
const root=path.resolve(__dirname,'..'), temp=fs.mkdtempSync(path.join(os.tmpdir(),'pokemon-dnd-ux8-'));
const chromePath=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const put=(name,data)=>{const file=path.join(temp,name);fs.writeFileSync(file,data);return file;};
const loader=put('ts.cjs',`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=function(source){return ts.transpileModule(source,{fileName:this.resourcePath,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText;};`);
const router=put('router.js',`
import {useSyncExternalStore} from 'react';
const subscribe=listener=>{addEventListener('popstate',listener);return()=>removeEventListener('popstate',listener)};
const current=()=>location.href;
export function useRouter(){
 const url=new URL(useSyncExternalStore(subscribe,current));
 const parts=url.pathname.split('/');
 const query={...Object.fromEntries(url.searchParams),id:parts[2],encounterId:parts[4]};
 return {query,pathname:url.pathname,asPath:url.pathname+url.search,replace:(path)=>{history.replaceState(null,'',path);dispatchEvent(new PopStateEvent('popstate'));return Promise.resolve(true);},push:(destination)=>{
  if(typeof destination==='string'){history.pushState(null,'',destination);dispatchEvent(new PopStateEvent('popstate'));return Promise.resolve(true);}
  const values=destination.query;
  const params=new URLSearchParams(values);params.delete('id');params.delete('encounterId');
  history.pushState(null,'',url.pathname+'?'+params);dispatchEvent(new PopStateEvent('popstate'));return Promise.resolve(true);
 }};
}
`);
const link=put('link.js',"import React from 'react';export default function Link(props){return React.createElement('a',{...props,onClick:event=>{props.onClick?.(event);const target=new URL(props.href,location.href);if(target.pathname===location.pathname){event.preventDefault();history.pushState(null,'',target.href);dispatchEvent(new PopStateEvent('popstate'));}}});}");
const noop=put('noop.js',"export const requireSession=()=>null;export const useSession=()=>({data:null});export const signOut=()=>{};export default function Noop(){return null;}");
const entry=put('entry.js',`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {useRouter} from 'next/router';
import GMCenter from '@/pages/campaigns/[id]/gm';
const now='2026-11-26T12:00:00Z';
const gid=n=>'12000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(status,n,owned=true)=>({id:gid(n),status,version:3,createdAt:now,updatedAt:now,kind:'wild',battlefield:'grid',combatants:2,owned,archivedAt:null,archiveEligible:status==='setup'||status==='completed',canManage:true,difficultyOverride:'campaign'});
let rows=[row('setup',1),row('setup',2,false),row('active',3),row('completed',4)];
if(new URL(location.href).searchParams.has('ready'))rows=rows.filter(item=>item.status!=='active');
let mode='human',difficulty='normal',opponents=[];
const real=fetch;
window.commands=[];
window.archiveFailure=false;
window.stopLive=()=>{rows=rows.filter(row=>row.status!=='active');};
window.noEncounters=()=>{rows=[];};
window.fetch=async(input,options)=>{
 const url=new URL(input,location.href), path=url.pathname, method=options?.method??'GET';
 if(!path.startsWith('/api/'))return real(input,options);
 if(path.includes('/blocked/'))return Response.json({error:'GM permission required'},{status:403});
 if(path.endsWith('/members'))return Response.json([{id:'trainer',userId:'user',name:'Trainer member',status:'active',isPlayer:true,isDm:false,trainerName:'Fixture trainer'}]);
 if(path.endsWith('/gm-party'))return Response.json({scope:'own',hasMore:false,rows:[{id:'pk-1',name:'Charmander',number:4,trainerName:'Fixture trainer',data:{given_name:'A very long nickname for overflow testing',hit_points:16,current_hit_points:8,level:4,type:['Fire'],selected_moves:['Scratch']}}]});
 if(path.endsWith('/encounters')){
  if(method==='POST'){
   window.creationRequest={query:url.search,body:JSON.parse(options.body)};
   const next=row('setup',10+rows.length);
   rows=[...rows,next];
   return Response.json({...next,campaignId:'fixture',state:{modelVersion:2}},{status:201});
  }
  return Response.json({campaignName:'Verdant Expedition With A Long Campaign Name',isPlayer:false,manager:true,campaignActive:true,canCreate:true,
   counts:{preparing:rows.filter(row=>row.status==='setup').length,ongoing:rows.filter(row=>row.status==='active'||row.status==='paused').length,completed:rows.filter(row=>row.status==='completed').length},
   activeCount:rows.filter(row=>row.status==='active').length,trainerCount:1,dmMode:mode,difficulty,owner:true,ownerPlays:false,playMode:'multiplayer',importPolicy:'restricted',archivedCount:rows.filter(row=>row.archivedAt).length,encounters:rows.filter(row=>Boolean(row.archivedAt)===url.searchParams.has('archived')),hasMore:false});
 }
 if(path.includes('/encounters/')){
  const id=path.split('/').at(-1), record=rows.find(row=>row.id===id);
  if(!record)return Response.json({error:'Encounter not found'},{status:404});
  if(method!=='GET'){
   const body=JSON.parse(options.body);window.commands.push({method,id,body});
   if(body.expectedVersion!==record.version)return Response.json({error:'Stale encounter version'},{status:409});
   if(method==='PATCH'){
    if(body.action==='archive'||body.action==='restore'){
     await new Promise(resolve=>setTimeout(resolve,300));
     if(window.archiveFailure)return Response.json({error:'Refresh the encounter list'}, {status:409});
     if(!record.owned||!record.archiveEligible||body.expectedUpdatedAt!==record.updatedAt)return Response.json({error:'Operation unavailable'},{status:409});
     record.updatedAt=new Date().toISOString();record.archivedAt=body.action==='archive'?record.updatedAt:null;return Response.json(record);
    }
    record.status='completed';record.cancelled=true;record.version++;return Response.json(record);
   }
   const command=body.command;
   if(command.action==='configure')record.difficultyOverride=command.difficulty;
   if(command.action==='register')opponents.push({id:'enemy-'+record.version,kind:'pokemon',sideId:'side-1',name:'Charmander',pokemon:{speciesId:'charmander'},level:1,currentHP:12,maximumHP:12});
   if(command.action==='remove-setup')opponents=opponents.filter(actor=>actor.id!==command.actorId);
   record.version++;
  }
  const combatants=record.status==='setup'?opponents:[{id:'fighter',name:'Charmander',currentHP:8,maximumHP:12,kind:'pokemon',deployment:'active'}];
  return Response.json({id,version:record.version,state:{id,status:record.status,combatants,turn:{round:3}},events:[{version:2,kind:'attack',details:{message:'Attack resolved'}}]});
 }
 if(method==='PATCH'){const body=JSON.parse(options.body);window.commands.push({method,path,body});mode=body.dmMode;difficulty=body.settings.difficulty;return Response.json({dmMode:mode,settings:{difficulty}});}
 return Response.json({});
};
function Fixture(){const router=useRouter();return React.createElement(GMCenter,{campaignId:router.query.id??'fixture'});}
createRoot(document.querySelector('#root')).render(React.createElement(Fixture));
`);
const config={mode:'production',optimization:{minimize:false},entry,output:{path:temp,filename:'bundle.js'},resolve:{extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules'],alias:{'@/services/campaign-permissions$':noop,'@/lib/require-session$':noop,'next/router$':router,'next/link$':link,'next/head$':noop,'next-auth/react$':noop,'@':path.join(root,'src')}},module:{rules:[{test:/\.tsx?$/,include:path.join(root,'src'),use:loader}]}};
const styles=['game.css','campaign-hq.css','collection.css','battle-preparation.css','battle-archive.css'].map(n=>fs.readFileSync(path.join(root,'src/styles',n),'utf8')).join('\n');
const html='<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#101925;font-family:system-ui,sans-serif}button{font:inherit;background:none;border:0;color:inherit}a{color:inherit;text-decoration:none}'+styles+'</style><div id="root" class="game-layout"></div><script src="/bundle.js"></script>';
const server=http.createServer((req,res)=>{if(req.url==='/bundle.js'){res.setHeader('content-type','text/javascript; charset=utf-8');fs.createReadStream(path.join(temp,'bundle.js')).pipe(res);}else if(/^\/data\/[a-z_]+\.json$/.test(req.url)){res.setHeader('content-type','application/json');fs.createReadStream(path.join(root,'public',req.url.slice(1))).pipe(res);}else if(req.url==='/game/adventure-valley.png'){res.setHeader('content-type','image/png');fs.createReadStream(path.join(root,'public',req.url.slice(1))).pipe(res);}else{res.setHeader('content-type','text/html; charset=utf-8');res.end(html);}});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(){
 await new Promise((resolve,reject)=>wp.webpack(config,(err,stats)=>err||stats.hasErrors()?reject(err||Error(stats.toString({all:false,errors:true}))):resolve()));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port, profile=path.join(temp,'chrome');
 if (!fs.existsSync(chromePath)) throw Error('Set CHROME_PATH to a local Chrome or Chromium executable.');
 const chrome=spawn(chromePath,['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--disable-gpu','--disable-background-networking','--host-resolver-rules=MAP raw.githubusercontent.com ~NOTFOUND','--no-first-run','about:blank'],{stdio:'ignore',windowsHide:true});
 let ws;
 try{
  const flag=path.join(profile,'DevToolsActivePort');for(let i=0;!fs.existsSync(flag)&&i<80;i++)await sleep(100);
  const port=fs.readFileSync(flag,'utf8').split(/\r?\n/)[0];
  const targets=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let seq=0;const waiting=new Map();ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.method==='Runtime.exceptionThrown')console.error(msg.params.exceptionDetails.exception?.description??msg.params.exceptionDetails.text);if(waiting.has(msg.id)){const {resolve,reject}=waiting.get(msg.id);waiting.delete(msg.id);if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);}});
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;waiting.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const js=async expression=>{const out=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(out.exceptionDetails)throw Error(out.exceptionDetails.text);return out.result.value;};
  async function waitFor(expr){for(let i=0;i<100;i++){if(await js(expr))return;await sleep(75);}throw Error('Timed out: '+expr+' '+await js("JSON.stringify({feedback:document.querySelector('.prep-map-feedback')?.textContent,drop:document.querySelector('[data-drop]')?.dataset,commands:window.commands,lastCommand:window.lastCommand,active:document.activeElement?.outerHTML.slice(0,250),tokens:Array.from(document.querySelectorAll('.prep-map-dialog [data-tile] .prep-map-token')).map(t=>t.parentElement.dataset.tile)})"));}
  const click=expr=>js('('+expr+').click()');
  await cdp('Runtime.enable');
  await cdp('Page.bringToFront');
  const key=async (key,code,keyCode)=>{for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:keyCode});};
 const rootRoute='/campaigns/fixture/gm';
 const button=label=>"Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==="+JSON.stringify(label)+")";
 const link=label=>"Array.from(document.querySelectorAll('a')).find(a=>a.textContent.trim()==="+JSON.stringify(label)+")";
 const sectionLink=label=>"Array.from(document.querySelectorAll('.gm-nav a')).find(a=>a.textContent.trim()==="+JSON.stringify(label)+")";
 async function navigate(path,selector){await cdp('Page.navigate',{url:origin+path});await waitFor("location.href==="+JSON.stringify(origin+path)+"&&!!document.querySelector("+JSON.stringify(selector)+")");}
 async function capture(name){
  if(!process.env.UX8_SCREENSHOTS)return;
  const {data}=await cdp('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(process.env.UX8_SCREENSHOTS,'ux8-'+name+'.png'),Buffer.from(data,'base64'));
 }
 for(const width of viewports.widths){
  for(const height of viewports.heights(width)){
   await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   await navigate(rootRoute,'.gm-hero');
   assert.equal(await js("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),true);
   assert.equal(await js("document.querySelectorAll('.gm-nav a').length"),6);
   assert.equal(await js("Array.from(document.querySelectorAll('.gm-entry')).some(entry=>entry.textContent.includes('In progress')&&entry.querySelector('.gm-danger').disabled)"),true);
   assert.equal(await js("!Array.from(document.querySelectorAll('.gm-entry')).find(entry=>entry.textContent.includes('Owned by another account')).querySelector('.gm-danger')"),true);
   if((width===1440&&height===900)||width===390)await capture('overview-'+width);
  for(const name of ['Encounters','Bestiary','Party','DM settings','Live encounter']){
   await click(sectionLink(name));
   await waitFor(sectionLink(name)+"?.getAttribute('aria-current')==='page'");
   assert.equal(await js("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),true,name+' at '+width);
   if(name==='Encounters'){
    await click(link('Archived (0)'));
    await waitFor("document.body.textContent.includes('No archived encounters on this page.')");
    assert.equal(await js("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),true,'Archived at '+width);
   }
  }
  }
  console.log(width+'px GM overview and all six route sections passed');
 }
 await navigate(rootRoute+'?section=encounters','.gm-entry');
 await click(button('Create New Encounter'));
 await waitFor("!!("+button('Create encounter')+")");
 assert.equal(await js("document.querySelector('dialog').textContent.includes('Pokémon-only encounter')"),true);
 await click(button('Create encounter'));
 await waitFor("location.pathname.endsWith('/battle')&&location.search==='?encounter=12000000-0000-4000-8000-000000000014'");
 assert.deepEqual(await js('window.creationRequest'),{query:'',body:{kind:'wild'}});
 console.log('GM Center uses the ordinary Pokémon-only creation request and navigates to the saved ID');
 await navigate(rootRoute+'?section=bestiary&encounter=12000000-0000-4000-8000-000000000001','.gm-panel');
 const search="document.querySelector('input[type=search]')";
 await js(search+'.focus()');await cdp('Input.insertText',{text:'Charmander'});
 await waitFor("!!("+button('Add Charmander')+") && !("+button('Add Charmander')+").disabled");
 await click(button('Add Charmander'));
 await waitFor("!!("+button('Remove Charmander')+")");
 await click(button('Add Charmander'));
 await waitFor("Array.from(document.querySelectorAll('button')).filter(b=>b.textContent.trim()==='Remove Charmander').length===2");
 await click(button('Remove Charmander'));
 await waitFor("Array.from(document.querySelectorAll('button')).filter(b=>b.textContent.trim()==='Remove Charmander').length===1");
 assert.equal(await js("new Set(window.commands.map(command=>command.id)).size"),1);
 await capture('bestiary-360');
 await navigate(rootRoute+'?section=party','.gm-panel');
 await waitFor("!!("+button('Inspect A very long nickname for overflow testing')+")");
 await click(button('Inspect A very long nickname for overflow testing'));
 await waitFor("document.querySelector('dialog[open]')?.textContent.includes('8/16 saved HP')");
 await key('Escape','Escape',27);
 await waitFor("!document.querySelector('dialog[open]')");
 assert.equal(await js('window.commands.length'),0);
 await navigate(rootRoute+'?section=settings','.gm-panel');
 assert.equal(await js(button('Save campaign settings')+'.disabled'),true);
 await navigate(rootRoute+'?section=settings&ready=1','.gm-panel');
 await click(button('Assisted DM'));
 await click(button('Save campaign settings'));
 await waitFor("document.body.textContent.includes('Settings saved.')");
 assert.equal(await js("window.commands[0].body.dmMode"),'assisted');
 await js("(()=>{const select=Array.from(document.querySelectorAll('select')).find(el=>el.parentElement.textContent.includes('Preparation'));select.selectedIndex=1;select.dispatchEvent(new Event('change',{bubbles:true}));})()");
 await waitFor("document.body.textContent.includes('Inherits campaign')");
 await js("(()=>{const select=Array.from(document.querySelectorAll('select')).find(el=>el.parentElement.textContent.includes('Difficulty override'));select.value='hard';select.dispatchEvent(new Event('change',{bubbles:true}));})()");
 await click(button('Save encounter override'));
 await waitFor("document.body.textContent.includes('Effective hard')");
 await navigate(rootRoute+'?section=live&encounter=12000000-0000-4000-8000-000000000003','.gm-panel');
 await waitFor("!!("+link('Open live GM controls')+")");
 assert.match(await js(link('Open live GM controls')+".getAttribute('href')"),/encounter=12000000-0000-4000-8000-000000000003&gm=1$/);
 await navigate(rootRoute+'?section=encounters','.gm-panel');
 await click(button('Cancel preparation'));
 await click(button('Keep encounter'));
 assert.equal(await js('window.commands.length'),0);
 await click(button('Cancel preparation'));
 await click(button('Confirm cancellation'));
 await waitFor("document.querySelector('[role=status]')?.textContent.includes('kept in the journal')");
 await click(button('Remove encounter'));
 await waitFor("!!document.querySelector('dialog[open]')");
 await key('Escape','Escape',27);
 await waitFor("document.activeElement.textContent.trim()==='Remove encounter'");
 await click(button('Remove encounter'));
 await js('window.archiveFailure=true');
 await click(button('Confirm archive'));
 await waitFor("!!document.querySelector('dialog[open] button[disabled]')");
 await waitFor("document.querySelector('dialog[open] [role=alert]')?.textContent.includes('Refresh the encounter list')");
 await js('window.archiveFailure=false');
 await click(button('Confirm archive'));
 await waitFor("document.body.textContent.includes('Encounter archived.')");
 await waitFor("!!("+link('Archived (1)')+")");
 await click(link('Archived (1)'));
 await waitFor("!!("+button('Restore encounter')+")");
 assert.equal(await js("document.querySelector('.gm-entry').textContent.includes('Archived')"),true);
 await capture('archive-360');
 await click(button('Restore encounter'));
 await click(button('Confirm restore'));
 await waitFor("document.body.textContent.includes('Encounter restored')");
 await waitFor("!!("+link('Archived (0)')+")");
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await navigate(rootRoute+'?section=encounters','.gm-panel');
 await click(button('Archive encounter'));
 await click(button('Confirm archive'));
 await waitFor("!!("+link('Archived (1)')+")");
 await click(link('Archived (1)'));
 await waitFor("!!("+button('Restore encounter')+")");
 assert.match(await js(link('View results')+".getAttribute('href')"),/12000000-0000-4000-8000-000000000004/);
 await capture('archive-1440');
 await click(button('Restore encounter'));
 await click(button('Confirm restore'));
 await waitFor("document.body.textContent.includes('Encounter restored')");
 await navigate('/campaigns/blocked/gm','[role=alert]');
 await waitFor("document.querySelector('[role=alert]').textContent.includes('GM permission')");
 console.log('Archive/restore, ownership, errors and focus, versioned bestiary edits, read-only inspection, live ID and role denial passed');
 }finally{if(ws)ws.close();chrome.kill();server.close();}
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1});
