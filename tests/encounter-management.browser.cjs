const viewports=require('./ux-viewports.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const wp=require('next/dist/compiled/webpack/webpack');wp.init();
const root=path.resolve(__dirname,'..'), temp=fs.mkdtempSync(path.join(os.tmpdir(),'pokemon-dnd-ux72-'));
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
const link=put('link.js',"import React from 'react';export default function Link(props){return React.createElement('a',props);}");
const noop=put('noop.js',"export const requireSession=()=>null;export const useSession=()=>({data:null});export const signOut=()=>{};export default function Noop(){return null;}");
const entry=put('entry.js',`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {useRouter} from 'next/router';
import Headquarters from '@/pages/campaigns/[id]/index';
import Encounters from '@/pages/campaigns/[id]/encounters/index';
import AdventureScreen from '@/components/campaign/AdventureScreen';
const fixture='fixture';
const guid=number=>'12000000-0000-4000-8000-'+String(number).padStart(12,'0');
const now='2026-11-26T15:00:00Z';
const seed=[['setup',1],['setup',2],['active',3],['completed',4]];
const createRow=([status,number])=>({id:guid(number),status,version:3,createdAt:now,updatedAt:now,kind:'wild',battlefield:'grid',combatants:2,readiness:{ready:1,total:2}});
const real=fetch;
const params=new URL(location.href).searchParams;
if(params.has('role'))sessionStorage.setItem('fixture-role',params.get('role'));
if(params.has('seed'))sessionStorage.setItem('fixture-rows',JSON.stringify(params.get('seed')==='empty'?[]:seed.map(createRow)));
const role=sessionStorage.getItem('fixture-role')??'owner';
const manage=['owner','gm','inactive','late-closed'].includes(role);
const isPlayer=role!=='gm';
const member={id:'member',userId:'member',status:'active',isPlayer,isDm:role==='gm',name:'Fixture player'};
const campaign={ownerId:['owner','inactive','late-closed'].includes(role)?'member':'owner',name:'Verdant Expedition',description:'Explore the crossing together.',status:role==='inactive'?'paused':'active',dmMode:'human',playMode:'multiplayer',experienceType:'milestone',startedAt:role==='late-closed'?now:null,settings:{allowLateJoin:false,allowPlayerInvites:role==='issuer',defaultActivePokemonLimit:1,difficulty:'normal',characterImportPolicy:'allowed',allowPlayerEncounterCreation:false}};
function rows(){return JSON.parse(sessionStorage.getItem('fixture-rows')??JSON.stringify(seed.map(createRow)));}
function save(data){sessionStorage.setItem('fixture-rows',JSON.stringify(data));}
window.commands=JSON.parse(sessionStorage.getItem('fixture-cmds')??'[]');
window.inviteCommands=[];
let worldStep=Number(sessionStorage.getItem('fixture-exploration')??0);
const capabilities={manager:manage,owner:campaign.ownerId==='member',player:isPlayer};
const adventure='/campaigns/'+fixture+'/adventure';
const visitIds=[guid(301),guid(302)];
function adventureResult(){return {campaignId:fixture,revision:worldStep,state:'scene',target:{kind:'adventure',href:adventure},capabilities};}
function record(value){window.commands.push(value);sessionStorage.setItem('fixture-cmds',JSON.stringify(window.commands));}
window.fetch=async(input,options)=>{
 const url=new URL(input,location.href);
 const path=url.pathname;
 if(!path.startsWith('/api/campaigns/'))return real(input,options);
 const method=options?.method??'GET';
 if(path.includes('/blocked/'))return Response.json({error:'Campaign not found'},{status:404});
 if(path.endsWith('/adventure/continue'))return Response.json(adventureResult());
 if(path.endsWith('/adventure/commands')&&method==='POST'){
  const body=JSON.parse(options.body);
  if(body.expectedRevision!==worldStep||body.command.visitId!==visitIds[worldStep]||body.command.connectionId!=='east')return Response.json({error:'Stale scene'},{status:409});
  worldStep=1;sessionStorage.setItem('fixture-exploration','1');return Response.json({revision:1});
 }
 if(path.endsWith('/adventure'))return Response.json({next:adventureResult(),campaign,trainer:true,definitions:[],journal:[],world:{
  runId:guid(300),visitId:visitIds[worldStep],status:'running',mode:'structured',title:'The Lamps of Bellwater',region:'Bellwater Marsh',
  location:worldStep?'causeway':'landing',scene:worldStep?'Marks in the silt':'The missing signal',narrative:'A ferrymaster greets your party.',
  locations:[{key:'landing',name:'Reed Landing',description:'The dock',visited:true},{key:'causeway',name:'Glass Causeway',description:'The crossing',visited:!!worldStep}],
  map:{entry:'landing',nodes:[{id:'landing',name:'Reed Landing',state:worldStep?'unreachable':'current',description:'The dock'},
    {id:'causeway',name:'Glass Causeway',state:worldStep?'current':'reachable',description:'The crossing',connectionId:worldStep?undefined:'east'}],
    routes:[{from:'landing',to:'causeway',frontier:false}]},
  connections:[{key:'east',origin:'landing',destination:'causeway'}],actions:[],objectives:[{key:'signal',title:'Restore the signal lamp',required:true,status:'open'}],requests:[],
 }});
 if(path.endsWith('/members'))return Response.json([member]);
 if(path.endsWith('/character'))return Response.json({character:{name:'My Trainer'},pokemon:[{id:'poke',name:'Bulbasaur',number:1,data:{current_hit_points:8,hit_points:10}}]});
 if(path.endsWith('/'+fixture))return Response.json({campaign,membership:member});
 if(path.includes('/invitations')){
  const active=[{id:'old',expiresAt:'2020-01-01T00:00:00Z',maxUses:1,useCount:0,revokedAt:null}];
  if(method==='GET')return Response.json(active);
  if(method==='POST'){
   window.inviteCommands.push({method,path,body:JSON.parse(options.body)});
   return Response.json({code:'a'.repeat(64),invitation:{id:'new',expiresAt:'2120-01-01T00:00:00Z',maxUses:1,useCount:0,revokedAt:null}},{status:201});
  }
  if(method==='DELETE'){window.inviteCommands.push({method,path});return new Response(null,{status:204});}
 }
 const list=rows();
 if(path.endsWith('/encounters')&&method==='POST'){
  if(url.search)throw Error('Ordinary encounter creation must not send a query flag');
  record({method,body:JSON.parse(options.body)});
  await new Promise(resolve=>setTimeout(resolve,300));
  if(!manage||role==='inactive'||window.rejectCreate)return Response.json({error:'Encounter creation permission required'},{status:403});
  const row=createRow(['setup',10+list.length]);
  save([...list,row]);
  return window.ambiguous?Response.json({error:'Lost response'},{status:500}):Response.json({...row,campaignId:fixture,state:{modelVersion:2}},{status:201});
 }
 if(path.endsWith('/encounters')){
  if(url.searchParams.get('overview')!=='1')return Response.json(list);
  const ongoing=list.filter(row=>row.status==='active'||row.status==='paused').length;
  const preparing=list.filter(row=>row.status==='setup').length;
  return Response.json({campaignName:campaign.name,isPlayer,manager:manage,canCreate:manage,campaignActive:campaign.status==='active',
   counts:{preparing,ongoing,completed:list.length-preparing-ongoing},hasMore:false,encounters:list.filter(row=>row.status!=='completed').map(row=>({...row,canManage:manage}))});
 }
 if(path.includes('/encounters/')&&method==='PATCH'){
  const id=path.split('/').at(-1), body=JSON.parse(options.body);
  record({method,id,body});
  const row=list.find(row=>row.id===id);
  if(!manage)return Response.json({error:'Encounter management permission required'},{status:403});
  if(!row)return Response.json({error:'Encounter not found'},{status:404});
  if(window.stale||row.version!==body.expectedVersion)return Response.json({error:'Stale encounter version'},{status:409});
  row.status=body.action==='terminate'?'completed':body.action==='pause'?'paused':'active';row.version++;save(list);
  return Response.json(row);
 }
 return Response.json({state:{status:'setup',combatants:[]}});
};
function Fixture(){
 const router=useRouter();
 if(location.pathname.endsWith('/encounters'))return React.createElement(Encounters);
 if(location.pathname.endsWith('/adventure'))return React.createElement(AdventureScreen);
 if(location.pathname.endsWith('/studio'))return React.createElement(AdventureScreen,{screen:'studio'});
 if(location.pathname.endsWith('/battle'))return React.createElement('h1',{id:'arena'},router.query.encounter);
 return React.createElement(Headquarters);
}
Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.fixtureClipboard=value;}}});
createRoot(document.querySelector('#root')).render(React.createElement(Fixture));
`);
const config={mode:'production',optimization:{minimize:false},entry,output:{path:temp,filename:'bundle.js'},resolve:{extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules'],alias:{'@/lib/require-session$':noop,'next/router$':router,'next/link$':link,'next/head$':noop,'next-auth/react$':noop,'@':path.join(root,'src')}},module:{rules:[{test:/\.tsx?$/,include:path.join(root,'src'),use:loader}]}};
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
 const base='/campaigns/fixture', ids=[1,2,3,4].map(n=>'12000000-0000-4000-8000-'+String(n).padStart(12,'0'));
 const button=label=>"Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==="+JSON.stringify(label)+")";
 async function navigate(route,selector){
  await cdp('Page.navigate',{url:origin+route});
  await waitFor("location.href==="+JSON.stringify(origin+route)+"&&!!document.querySelector("+JSON.stringify(selector)+")");
 }
 async function capture(name){
  if(!process.env.UX72_SCREENSHOTS)return;
  const {data}=await cdp('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(process.env.UX72_SCREENSHOTS,'ux72-'+name+'.png'),Buffer.from(data,'base64'));
 }
 for(const role of ['owner','gm','issuer','player','inactive','late-closed']){
   await navigate(base+'?role='+role,'.campaign-party');
   const invite=button('Invite Players');
   assert.equal(await js("!!("+invite+")"),role!=='player');
   if(role==='player'){
    assert.equal(await js("document.querySelector('.campaign-party').textContent.includes('Ask the owner or a GM')"),true);
    continue;
   }
   await click(invite);
   await waitFor("!!document.querySelector('dialog[open].campaign-invite-dialog')");
   await waitFor("document.querySelector('dialog[open]').textContent.includes('Expired')");
   if(role==='inactive'||role==='late-closed'){
    assert.equal(await js(button('Generate invitation')+".matches(':disabled')"),true);
    const reason=role==='inactive'?'inactive':'late joining is disabled';
    assert.equal(await js("document.querySelector('dialog[open]').textContent.includes("+JSON.stringify(reason)+")"),true);
   }else{
    assert.equal(await js(button('Generate invitation')+".matches(':disabled')"),false);
   }
   if(role==='owner'){
    await click(button('Generate invitation'));
    await waitFor("!!document.querySelector('[aria-label=\"Invitation link\"]')");
    await click(button('Copy link'));
    await waitFor("document.querySelector('dialog[open]').textContent.includes('Invitation link copied.')");
    assert.equal(await js("window.fixtureClipboard"),origin+'/campaigns/join#'+'a'.repeat(64));
    await click(button('Revoke'));
    await waitFor("document.querySelector('dialog[open]').textContent.includes('Invitation revoked.')");
    assert.equal(await js("window.inviteCommands.some(command=>command.method==='DELETE'&&command.path.endsWith('/invitations/new'))"),true);
   }
   await key('Escape','Escape',27);
   await waitFor("!document.querySelector('dialog[open]')");
 }
 console.log('Owner, GM, authorized and unauthorized player Party controls, policy notices, invite copy and revoke fixtures passed');
 const nav=(selector,label)=>"Array.from(document.querySelectorAll("+JSON.stringify(selector+" a")+")).find(a=>a.textContent.trim()==="+JSON.stringify(label)+")";
 for(const width of viewports.widths){
  for(const height of viewports.heights(width)){
   await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   await navigate(base+'?role=owner&seed=mixed','.next-adventure');
   await waitFor("document.querySelector('.next-adventure').textContent.includes('Choose a battle')");
   for(const selector of ['.campaign-sidebar','.campaign-bottom-nav']){
    for(const [label,path] of [['Adventure','/adventure'],['Party','#party'],['Pokémon','/pokemon'],['Bag','/bag'],['Journal','/history']]){
     assert.equal(await js(nav(selector,label)+".getAttribute('href')"),base+path);
    }
   }
   await waitFor("!!document.querySelector('.adventure-lead a[href$=\"/adventure\"]')");
   assert.equal(await js("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),true);
   if(width===390||width===1440&&height===900)await capture('headquarters-'+width);
   await click(nav('.next-adventure','View Battles'));
   await waitFor("document.querySelectorAll('.encounter-card').length===3");
   assert.equal(await js(nav('.campaign-sidebar','Battle encounters')+".getAttribute('aria-current')"),'page');
   assert.equal(await js("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),true);
   for(const [index,id] of ids.slice(0,3).entries()){
    const link=await js("Array.from(document.querySelectorAll('.encounter-card a')).find(a=>a.href.endsWith("+JSON.stringify(id)+"))?.textContent.trim()");
    assert.equal(link,index<2?'Join Battle':'Resume Battle');
   }
   assert.equal(await js("Array.from(document.querySelectorAll('.encounter-toolbar a')).find(link=>link.textContent.includes('Adventure Journal')).getAttribute('href')"),base+'/history');
   assert.equal(await js("Array.from(document.querySelectorAll('.encounter-toolbar a')).find(link=>link.textContent.includes('Archived encounters')).getAttribute('href')"),base+'/gm?section=encounters&archived=1');
   assert.equal(await js("document.querySelector('[aria-label=\\\"Campaign encounter totals\\\"]').textContent.includes('2 preparing')"),true);
   if(width===390||width===1440&&height===900)await capture('battle-'+width);
  }
  console.log(width+'px real headquarters and Battle route passed');
 }
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await navigate(base+'?role=owner&seed=mixed','.next-adventure');
 await click(nav('.campaign-bottom-nav','Party'));
 await waitFor("location.hash==='#party' && document.activeElement?.id==='party' && document.getElementById('party')?.getBoundingClientRect().top < 180");
 await click(nav('.adventure-lead','Continue Adventure'));
 await waitFor("document.querySelector('.region-map-node[aria-current=location]')?.textContent.includes('Reed Landing')");
 await js("document.querySelector('.region-map-node[data-state=reachable]').click()");
 await click(button('Travel to Glass Causeway'));
 await waitFor("document.querySelector('.region-map-node[aria-current=location]')?.textContent.includes('Glass Causeway')");
 await cdp('Page.reload');
 await waitFor("document.querySelector('.region-map-node[aria-current=location]')?.textContent.includes('Glass Causeway')");
 await js("document.querySelector('[aria-label=\\\"Region map\\\"]').scrollIntoView({block:'start'});true");
 await capture('adventure-390');
 assert.equal(await js("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),true);
 await navigate(base+'/studio?role=player','[role=alert]');
 assert.match(await js("document.querySelector('[role=alert]').textContent"),/requires campaign manager/);
 console.log('Continue Adventure, map travel and reload recovery, role-gated Studio, and mobile navigation passed');
 await navigate(base+'?role=owner&seed=mixed','.next-adventure');
 await click(button('Create New Encounter'));
 await waitFor("!!document.querySelector('dialog[open]')");
 await js("("+button('Create encounter')+").click();("+button('Create encounter')+").click()");
 await waitFor("!!document.querySelector('#arena')");
 const created=await js("document.querySelector('#arena').textContent");
 assert.ok(!ids.includes(created));
 await cdp('Page.reload');
 await waitFor("document.querySelector('#arena')?.textContent==="+JSON.stringify(created));
 assert.equal(await js("window.commands.filter(command=>command.method==='POST').length"),1);
 const history=await cdp('Page.getNavigationHistory');
 await cdp('Page.navigateToHistoryEntry',{entryId:history.entries[history.currentIndex-1].id});
 await waitFor("!!document.querySelector('.next-adventure')");
 await cdp('Page.navigateToHistoryEntry',{entryId:history.entries[history.currentIndex].id});
 await waitFor("document.querySelector('#arena')?.textContent==="+JSON.stringify(created));
 assert.equal(await js("window.commands.filter(command=>command.method==='POST').length"),1);
 await navigate(base+'/encounters','.encounter-card');
 assert.equal(await js("document.querySelectorAll('.encounter-card').length"),4);
 await click(button('Create New Encounter'));
 await js('window.rejectCreate=true');
 await click(button('Create encounter'));
 await waitFor("document.querySelector('dialog [role=alert]')?.textContent.includes('permission')");
 await js('window.rejectCreate=false;window.ambiguous=true;true');
 await click(button('Create encounter'));
 await waitFor("document.querySelector('dialog [role=alert]')?.textContent.includes('may have created')");
 assert.equal(await js('!('+button('Create encounter')+')'),true);
 await cdp('Page.reload');
 await waitFor("!!("+button('Check encounter creation')+")");
 await click(button('Check encounter creation'));
 await click(button('Refresh encounter list'));
 await waitFor("!!("+button('I checked the list')+")");
 await click(button('I checked the list'));
 await key('Escape','Escape',27);
 assert.equal(await js("document.querySelectorAll('.encounter-card').length"),5);
 await click(button('Cancel preparation'));
 await click(button('Keep encounter'));
 assert.equal(await js("window.commands.filter(c=>c.method==='PATCH').length"),0);
 await click(button('Cancel preparation'));
 await js('window.stale=true');
 await click(button('Confirm cancellation'));
 await waitFor("Array.from(document.querySelectorAll('[role=alert]')).some(el=>el.textContent.includes('Stale encounter version'))");
 await waitFor("!document.querySelector('[role=status]')?.textContent.includes('Refreshing')");
 await js('window.stale=false');
 await click(button('Cancel preparation'));
 await click(button('Confirm cancellation'));
 await waitFor("document.querySelectorAll('.encounter-card').length===4");
 assert.equal(await js("window.commands.filter(c=>c.method==='PATCH').length"),2);
 await click(button('Pause'));
 await waitFor("!!("+button('Unpause')+")");
 await waitFor("!("+button('Unpause')+").disabled");
 await click(button('Unpause'));
 await waitFor("!!("+button('Pause')+")");
 await waitFor("!("+button('End encounter')+").disabled");
 await click(button('End encounter'));
 await waitFor("document.querySelector('dialog h2')?.textContent.includes('End encounter')");
 await click(button('Confirm end encounter'));
 await waitFor("!Array.from(document.querySelectorAll('.encounter-card a')).some(a=>a.textContent.includes('Resume Battle'))");
 await navigate(base+'/encounters?role=player&seed=mixed','.encounter-card');
 assert.equal(await js("!Array.from(document.querySelectorAll('button')).some(b=>['Create New Encounter','Cancel preparation','End encounter'].includes(b.textContent.trim()))"),true);
 await navigate(base+'/encounters?role=inactive&seed=empty','.encounter-permission');
 assert.equal(await js("document.querySelector('.encounter-permission').textContent.includes('campaign is active')"),true);
 await navigate(base+'/encounters?role=gm&seed=empty','.encounter-heading');
 await click(button('Create New Encounter'));
 await click(button('Create encounter'));
 await waitFor("!!document.querySelector('#arena')");
 await navigate('/campaigns/blocked/encounters','[role=alert]');
 assert.equal(await js("document.querySelector('[role=alert]').textContent.includes('Campaign not found')"),true);
 console.log('Creation, returned ID, refresh, history, multiple drafts, ambiguous recovery, dismissal, stale and confirmed cancellation, player/GM policy and unavailable route passed');
 }finally{if(ws)ws.close();chrome.kill();server.close();}
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1});
