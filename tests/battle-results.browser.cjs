const viewports=require('./ux-viewports.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const wp=require('next/dist/compiled/webpack/webpack');wp.init();
const root=path.resolve(__dirname,'..'), temp=fs.mkdtempSync(path.join(os.tmpdir(),'pokemon-dnd-ux7-'));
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
 return {query,pathname:url.pathname,asPath:url.pathname+url.search,push:({query:values})=>{
  const params=new URLSearchParams(values);params.delete('id');params.delete('encounterId');
  history.pushState(null,'',url.pathname+'?'+params);dispatchEvent(new PopStateEvent('popstate'));return Promise.resolve(true);
 }};
}
`);
const link=put('link.js',"import React from 'react';export default function Link(props){return React.createElement('a',props);}");
const noop=put('noop.js',"export const requireSession=()=>null;export const useSession=()=>({data:null});export const signOut=()=>{};export default function Noop(){return null;}");
const entry=put('entry.js',`
import React from 'react';
import { createRoot } from 'react-dom/client';
import AdventureJournal from '@/pages/campaigns/[id]/history';
import Results from '@/pages/campaigns/[id]/encounters/[encounterId]/results';
const victory='12000000-0000-4000-8000-000000000001', defeat='12000000-0000-4000-8000-000000000002';
const ended='12000000-0000-4000-8000-000000000003', active='12000000-0000-4000-8000-000000000004';
const long='Very Long Campaign Name Kept Readable And Within The Archive At Narrow Sizes';
const actors=[{id:'one',name:'Ember',kind:'pokemon',sideId:'side-0',deployment:'active',level:4,currentHP:7,maximumHP:18,armorClass:11,volatile:[],pokemon:{speciesId:'charmander',learnedMoves:[{moveId:'ember',pp:{kind:'limited',remaining:2}}]}},{id:'two',name:'Ember',kind:'pokemon',sideId:'side-1',deployment:'active',level:4,currentHP:0,maximumHP:12,armorClass:10,volatile:[],pokemon:{speciesId:'bulbasaur',learnedMoves:[]}},{id:'trainer',name:'Trainer Fixture',kind:'trainer',sideId:'side-0',level:1,currentHP:5,maximumHP:8,armorClass:10}];
const createdAt='2026-11-26T10:00:00Z';
const rows=[
 {id:victory,kind:'wild',source:'authoritative',result:{kind:'victory',winner:'side-0'}},
 {id:defeat,kind:'trainer',source:'authoritative',result:{kind:'victory',winner:'side-1'}},
 {id:ended,kind:null,source:'legacy',result:{kind:'terminated',winner:null}}
].map(row=>({...row,createdAt,summary:{result:row.result,round:3,participants:actors.map(({id,name,sideId,currentHP,maximumHP})=>({id,name,sideId,currentHP,maximumHP})),log:['Fixture turn','Fixture resolved']}}));
const events=[{version:4,kind:'attack',details:{message:'Ember resolved a move',attackBreakdown:{actor:'Ember',target:'Bulbasaur',move:'Ember',accuracy:{rolls:[20],selectedIndex:0,modifier:4,total:24,ac:13,hit:true,critical:true,condition:'normal'},damage:{rolls:[{faces:[5,6],sides:6,modifier:2,total:13}],selectedIndex:0,subtotal:13,typeMultiplier:2,afterType:26,final:26},hpLost:17,temporaryHpLost:0},rolls:[{label:'Attack roll',max:20,value:20,roller:'Ember'},{label:'Damage roll',max:6,value:5,roller:'Ember'},{label:'Damage roll',max:6,value:6,roller:'Ember'}],command:{actorId:'one'}}},{version:2,kind:'move',details:{message:'Ember moved',command:{actorId:'one'}}}];
const accuracy={rolls:[19],selectedIndex:0,modifier:2,total:21,ac:13,hit:true,critical:false,condition:'normal'};
const strikes=[2,3,4].map((n,i)=>({actor:'Exeggcute',target:'Squirtle',move:'Barrage',accuracy,...(i?{automaticHit:true}:{}),damage:{rolls:[{faces:[n],sides:4,modifier:0,total:n}],selectedIndex:0,subtotal:n,typeMultiplier:1,afterType:n,final:n},hpLost:n,temporaryHpLost:0}));
const multiEvents=[{version:5,kind:'attack',details:{message:'Exeggcute used Barrage: 3/3 strikes hit, 9 total damage',attackBreakdown:{actor:'Exeggcute',target:'Squirtle',move:'Barrage',accuracy,hpLost:9,temporaryHpLost:0,multiHit:{strikes,controlRolls:[{kind:'count',value:3,beforeStrike:1}],total:9}},rolls:[],command:{actorId:'two'}}}];
const real=fetch;
window.requests=[];
window.fetch=async (input,options)=>{
 const url=new URL(input,location.href);
 if(!url.pathname.startsWith('/api/'))return real(input,options);
 window.requests.push({method:options?.method??'GET',path:url.pathname});
 if(url.pathname.includes('/blocked/'))return Response.json({}, {status:403});
 const id=url.searchParams.get('entry');
 if(id){
  if(id===active)return Response.json({}, {status:409});
  const row=rows.find(row=>row.id===id);
  return row?Response.json({campaignName:long,entry:row,state:row.source==='legacy'?null:{kind:row.kind,status:'completed',result:row.result,initiative:[{combatantIds:['one','two']}],combatants:actors},events:row.source==='legacy'?[]:row.id===defeat?multiEvents:events,completedAt:createdAt}):Response.json({}, {status:404});
 }
 if(url.pathname.endsWith('/adventure'))return Response.json({campaign:{name:long},next:{campaignId:'fixture',capabilities:{player:true,manager:false},state:'completed'},journal:[{revision:1,kind:'travel',message:'Party travelled to Reed Landing',createdAt},{revision:2,kind:'encounter-settled',message:'Party won the encounter',createdAt}]});
 const q=url.searchParams.get('q')?.toLowerCase();
 const filter=url.searchParams.get('filter');
 const results=rows.filter(row=>(!q||[row.kind,row.id].some(value=>value?.includes(q)))&&(!filter||filter==='all'||filter===(row.result.kind==='victory'?(row.result.winner==='side-0'?'victory':'defeat'):row.result.kind)));
 return Response.json({campaignName:long,totals:{completed:3,victory:1,defeat:1,terminated:1,draw:0,unknown:0,captures:1,xp:80},rows:results.map(row=>({...row,title:row.id===victory?'Wild Pok?mon in the reeds':undefined,xp:row.id===victory?80:0,captures:row.id===victory?1:0,portraits:{one:4,two:1}})),hasMore:false,active:[{id:active,kind:'raid',status:'active'}]});
};
createRoot(document.querySelector('#root')).render(location.pathname.endsWith('/results')?React.createElement(Results):React.createElement(AdventureJournal));
`);
const config={mode:'production',optimization:{minimize:false},entry,output:{path:temp,filename:'bundle.js'},resolve:{extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules'],alias:{'@/lib/require-session$':noop,'next/router$':router,'next/link$':link,'next/head$':noop,'next-auth/react$':noop,'@':path.join(root,'src')}},module:{rules:[{test:/\.tsx?$/,include:path.join(root,'src'),use:loader}]}};
const styles=['game.css','campaign-hq.css','collection.css','battle-preparation.css','battle-archive.css'].map(n=>fs.readFileSync(path.join(root,'src/styles',n),'utf8')).join('\n');
const html='<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0}button{font:inherit}a{color:inherit;text-decoration:none}'+styles+'</style><div id="root"></div><script src="/bundle.js"></script>';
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
  let seq=0;const waiting=new Map();ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(waiting.has(msg.id)){const {resolve,reject}=waiting.get(msg.id);waiting.delete(msg.id);if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);}});
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;waiting.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const js=async expression=>{const out=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(out.exceptionDetails)throw Error(out.exceptionDetails.text);return out.result.value;};
  async function waitFor(expr){for(let i=0;i<100;i++){if(await js(expr))return;await sleep(75);}throw Error('Timed out: '+expr+' '+await js("JSON.stringify({feedback:document.querySelector('.prep-map-feedback')?.textContent,drop:document.querySelector('[data-drop]')?.dataset,commands:window.commands,lastCommand:window.lastCommand,active:document.activeElement?.outerHTML.slice(0,250),tokens:Array.from(document.querySelectorAll('.prep-map-dialog [data-tile] .prep-map-token')).map(t=>t.parentElement.dataset.tile)})"));}
  const click=expr=>js('('+expr+').click()');
  await cdp('Page.bringToFront');
  const key=async (key,code,keyCode)=>{for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:keyCode});};
 const ids=['12000000-0000-4000-8000-000000000001','12000000-0000-4000-8000-000000000002','12000000-0000-4000-8000-000000000003','12000000-0000-4000-8000-000000000004'];
 const results=(id,campaign='fixture')=>'/campaigns/'+campaign+'/encounters/'+id+'/results';
 async function visit(route,width,height){
   await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   await cdp('Page.navigate',{url:origin+route});
   await waitFor('location.href==='+JSON.stringify(origin+route)+' && !!document.querySelector("main.archive-page h1")');
 }
 const button=label=>"Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==="+JSON.stringify(label)+")";
 const noOverflow="document.documentElement.scrollWidth<=document.documentElement.clientWidth";
 for(const width of viewports.widths){
  for(const height of viewports.heights(width)){
   await visit(results(ids[0]),width,height);
   assert.equal(await js("document.querySelector('h1').textContent"),'Victory');
   assert.equal(await js(noOverflow),true,width+'x'+height+' results');
   await visit('/campaigns/fixture/history?view=encounters',width,height);
   await waitFor("document.querySelectorAll('.journal-list article').length===3");
   assert.equal(await js(noOverflow),true,width+'x'+height+' journal');
  }
  console.log(width+'px results and journal at requested heights passed');
 }
 await visit(results(ids[0]),1440,900);
 assert(await js("document.querySelector('.results-highlights .attack-breakdown').textContent.includes('5 + 6 + 2 = 13')&&document.querySelector('.results-highlights .attack-breakdown').textContent.includes('9 excess damage')"));
 assert.deepEqual(await js("Array.from(document.querySelectorAll('.results-highlights .attack-die')).map(e=>e.textContent)"),['20','5','6']);
 assert.equal(await js("document.querySelector('.attack-die[data-natural=\"20\"]').textContent"),'20');
 const scenery=()=>js("(()=>{const style=getComputedStyle(document.querySelector('.archive-page'),'::before');return [style.position,style.width,style.height,style.backgroundPosition,style.backgroundSize,style.pointerEvents]})()");
 async function sceneryPixels(){
  const {data}=await cdp('Page.captureScreenshot',{format:'png'});
  return js("(async()=>{const img=new Image();img.src="+JSON.stringify('data:image/png;base64,'+data)+";await img.decode();const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);return [60,200,430].map(y=>Array.from(ctx.getImageData(25,y,1,1).data));})()");
 }
 const initialScenery=await scenery();
 const initialPixels=await sceneryPixels();
 assert.equal(initialPixels.some(pixel=>pixel.slice(0,3).some(channel=>channel<200)),true);
 assert.equal(initialScenery[0],'fixed');
 assert.equal(initialScenery[5],'none');
 const widthOfArchive=()=>js("document.querySelector('.archive-page').getBoundingClientRect().width");
 assert.equal(await js("document.querySelector('.archive-portrait').getBoundingClientRect().width"),80);
 assert.ok(await js("document.querySelector('.results-overview').getBoundingClientRect().width>document.querySelector('.archive-party-section').getBoundingClientRect().width"));
 for(const label of ['Performance','Battle Timeline','Progression']){
  await click(button(label));
  assert.deepEqual(await scenery(),initialScenery);
  assert.deepEqual(await sceneryPixels(),initialPixels);
  if(label==='Battle Timeline'){
   await click(button('Dice'));
   await click("document.querySelector('.archive-events details summary')");
   await js('window.scrollTo(0,400)');
   assert.deepEqual(await scenery(),initialScenery);
   await js('window.scrollTo(0,0)');
  }
  assert.equal(await widthOfArchive(),1200);
  if(process.env.UX73_SCREENSHOTS){
   const {data}=await cdp('Page.captureScreenshot',{format:'png'});
   fs.writeFileSync(path.join(process.env.UX73_SCREENSHOTS,'ux73-results-'+label.replaceAll(' ','-')+'.png'),Buffer.from(data,'base64'));
  }
 }
 await cdp('Page.reload');
 await waitFor("document.querySelector('h1')?.textContent==='Victory'");
 assert.equal(await widthOfArchive(),1200);
 await visit(results(ids[0]),390,768);
 async function screenshot(label){
  if(!process.env.BATTLE_ARCHIVE_SCREENSHOTS)return;
  const {data}=await cdp('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(process.env.BATTLE_ARCHIVE_SCREENSHOTS,'pokemondnd-ux7-'+label+'.png'),Buffer.from(data,'base64'));
 }
 const mobileScenery=await scenery();
 assert.equal(mobileScenery[0],'fixed');
 await click(button('Battle Timeline'));
 await click(button('Dice'));
 assert.deepEqual(await scenery(),mobileScenery);
 await click(button('Performance'));
 await screenshot('mobile-results');
 assert.equal(await js("document.querySelector('.archive-portrait').getBoundingClientRect().width"),48);
 console.log('Results shell 1200px at 1440px, '+await widthOfArchive()+'px at 390px; portrait frames 80px and 48px');
 const opener='document.querySelector('+JSON.stringify('[aria-label="Inspect Ember"]')+')';
 await js(opener+'.focus()');await click(opener);
 await waitFor("document.querySelector('dialog[open]')?.textContent.includes('2 PP')");
 await key('Escape','Escape',27);
 await waitFor("!document.querySelector('dialog[open]') && document.activeElement.getAttribute('aria-label')==='Inspect Ember'");
 await click(button('Battle Timeline'));
 assert.equal(await js("document.querySelector('.archive-events li').textContent.includes('Combatant moved')"),true);
 await click(button('Dice'));
 assert.equal(await js("document.querySelector('.archive-events li').textContent.includes('Pokémon move')"),true);
 await click(button('Progression'));
 assert.equal(await js("document.querySelector('[role=tabpanel]').textContent.includes('No confirmed XP')"),true);
 assert.equal(await js("window.requests.every(request=>request.method==='GET')"),true);
 await cdp('Page.reload');
 await waitFor("document.querySelector('h1')?.textContent==='Victory'");
 assert.equal(await js("window.requests.every(request=>request.method==='GET')"),true);
 await visit(results(ids[1]),1440,900);
 assert.equal(await js("document.querySelector('h1').textContent"),'Defeat');
 for(const [w,h] of [[1440,900],[390,768]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  await waitFor("!!document.querySelector('[aria-label=\"Multi-hit calculation\"]')");
  assert.deepEqual(await js("Array.from(document.querySelectorAll('.results-highlights .attack-die')).map(e=>e.textContent)"),['3','19','2','3','4']);
  assert(await js("document.querySelector('[aria-label=\"Multi-hit calculation\"]').textContent.includes('3/3 strikes hit')&&document.querySelector('[aria-label=\"Multi-hit calculation\"]').textContent.includes('Total calculated damage9')"));
  assert(await js("document.documentElement.scrollWidth<=innerWidth"));
 }
 console.log('Multi-hit archived dice and summary desktop/mobile PASS');
 await visit(results(ids[2]),390,768);
 assert.equal(await js("document.querySelector('h1').textContent"),'GM-ended');
 await click(button('Battle Timeline'));
 assert.equal(await js("document.querySelector('[role=tabpanel]').textContent.includes('Archived log excerpt')"),true);
 await visit(results(ids[3]),390,768);
 assert.equal(await js("document.querySelector('[role=alert]').textContent.includes('still in progress')"),true);
 await visit(results(ids[0],'blocked'),390,768);
 assert.equal(await js("document.querySelector('[role=alert]').textContent.includes('unavailable')"),true);
 await visit('/campaigns/fixture/history',1440,900);
 await waitFor("document.querySelectorAll('.story-timeline li').length===2&&document.querySelector('.journal-metrics').textContent.includes('+80')");
 await click(button('Exploration'));await waitFor("document.querySelectorAll('.story-timeline li').length===1");
 assert(await js("document.querySelector('.story-timeline').textContent.includes('Reed Landing')"));
 await click(button('View All Encounters'));await waitFor("document.querySelectorAll('.journal-list article').length===3");
 assert(await js("document.querySelector('.journal-preview').textContent.includes('+80 XP')"));
 await visit('/campaigns/fixture/history?filter=defeat',390,768);
 await waitFor("document.querySelectorAll('.journal-list article').length===1");
 assert.equal(await js("document.querySelector('.journal-list article').dataset.outcome"),'defeat');
 await click(button('GM-ended'));
 await waitFor("document.querySelector('.journal-list article')?.dataset.outcome==='terminated'");
 await visit('/campaigns/fixture/history?q=wild',1440,900);
 await waitFor("!!document.querySelector('.journal-preview')");
 await screenshot('desktop-journal');
 await waitFor("document.querySelectorAll('.journal-list article').length===1");
 assert.equal(await js("document.querySelector('.journal-preview a').getAttribute('href').includes('q=wild')"),true);
 await visit('/campaigns/fixture/history?q=unknown-record',390,768);
 await waitFor("document.querySelector('.archive-empty')?.textContent.includes('No matching battles')");
 console.log('Outcomes, inspection, keyboard focus, timeline, GET-only refresh, access errors, filters, search and empty states passed');
 } finally {if(ws)ws.close();chrome.kill();server.close();}
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1});
