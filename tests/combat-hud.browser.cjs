const viewports=require('./ux-viewports.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const wp=require('next/dist/compiled/webpack/webpack');wp.init();
const root=path.resolve(__dirname,'..'), temp=fs.mkdtempSync(path.join(os.tmpdir(),'pokemon-dnd-ux6-'));
const chromePath=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const put=(name,data)=>{const file=path.join(temp,name);fs.writeFileSync(file,data);return file;};
const loader=put('ts.cjs',`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=function(source){return ts.transpileModule(source,{fileName:this.resourcePath,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText;};`);
const router=put('router.js',"export const useRouter=()=>({pathname:'/campaigns/[id]/pokemon',query:{id:'campaign-fixture'},push:async href=>{location.assign(href);return true;}});");
const link=put('link.js',"import React from 'react';export default function Link(props){return React.createElement('a',props);}");
const noop=put('noop.js',"export const requireSession=()=>null;export const useSession=()=>({data:null});export const signOut=()=>{};export default function Noop(){return null;}");
const entry=put('entry.js',`
import React from 'react';
import {createRoot} from 'react-dom/client';
import Battle from '@/pages/campaigns/[id]/battle';
import CreateEncounter from '@/components/campaign/CreateEncounter';
import { authorizeMultiplayer, setReady } from '@/engine/core/multiplayer';
import {createEncounter,completeEncounter} from '@/engine/core/encounter';
import {createRulesetSnapshot} from '@/engine/core/rules';
import {startPrototype} from '@/engine/core/prototype';
import {createGameDataRegistry} from '@/engine/data/registry';
import {applyCombat} from '@/engine/core/persistent-combat';
import {createV2Encounter} from '@/engine/core/v2/snapshot';
import {applyV2Combat} from '@/engine/core/v2/combat';
import {publicV2Encounter,v2Lobby} from '@/engine/core/v2/views';
import {authorizeV2} from '@/engine/core/v2/access';
const realFetch=fetch;
const query=new URL(location.href).searchParams;
const destination=query.has('encounter')&&location.pathname.endsWith('/battle');
const role=destination?sessionStorage.getItem('rf1-mode'):query.get('role');
const createMode=role==='create-solo'?'flow-solo':role==='create-multi'?'flow-multi':null;
const flow=role==='flow-solo'||role==='flow-multi';
const multiFlow=role==='flow-multi';
const v2=role?.startsWith('v2-');
const v2Multi=role==='v2-multi';
const v2Adventure=role==='v2-adventure';
const manager=role!=='player'&&role!=='archive-player';
const id='12000000-0000-4000-8000-000000000000';
Promise.all(['pokemon_master_list','move_list','nature_list'].map(name=>fetch('/data/'+name+'.json').then(r=>r.json()))).then(raw=>{
 const registry=createGameDataRegistry(...raw);
 const ally=registry.getSpecies('charmander');
 const roster=flow||v2?[{id:'13000000-0000-4000-8000-000000000000',trainerId:'test-trainer',trainerName:'Test trainer',name:'Charmander',number:ally.number,
  data:{level:ally.baseLevel,current_level:null,armor_class:ally.armorClass,hit_points:ally.baseHP,current_hit_points:null,stats:Object.fromEntries(Object.entries(ally.abilityScores).map(([k,v])=>[k,{value:v}]))}}]:[];
 if(createMode){
  window.fetch=async (url,options)=>{
   if(url!=='/api/campaigns/fixture/encounters'||options.method!=='POST'||JSON.parse(options.body).kind!=='wild')throw Error('Unexpected creation request');
   sessionStorage.setItem('rf1-mode',createMode);
   sessionStorage.removeItem('rf1-encounter');
   return Response.json({id,campaignId:'fixture',status:'setup'},{status:201});
  };
  createRoot(document.querySelector('#root')).render(React.createElement(CreateEncounter,{campaignId:'fixture',campaignActive:true,canCreate:true}));
  return;
 }
 const setup=createEncounter(id,'wild',createRulesetSnapshot('classic',{initiative:'individual',opportunityAttacks:role==='reaction',reactions:true,trainerParticipation:role==='visual'||role==='trainer'}),123);
 let state={...startPrototype(setup,registry,['charmander','bulbasaur']).state,campaignId:'fixture'};
 state={...state,battlefieldTerrain:{'15,15':'wall','20,15':'water','25,15':'difficult'}};
 if(role==='visual'){
   const base=state.combatants[0];
   const trainer={...base,id:'visual-trainer',kind:'trainer',name:'Visible Trainer',position:{x:10,y:10,elevation:0}};
   state={...state,combatants:[...state.combatants,trainer]};
 }
 if(role==='trainer'){
   const trainer={...state.combatants[0],id:'fixture-trainer',kind:'trainer',name:'Fixture Trainer',sideId:'side-0',potions:0,position:{x:5,y:5,elevation:0}};
   state={...state,combatants:[...state.combatants,trainer],initiative:[{id:trainer.id,combatantIds:[trainer.id],initiative:30},...state.initiative],turn:{...state.turn,slotIndex:0,movementRemaining:{[trainer.id]:30}}};
 }
 if(role==='crowded'){
   const copy=state.combatants[0];
   const duplicate=Array.from({length:10},(_,index)=>({...copy,id:'duplicate-'+index,name:'A very long duplicate Pokémon nickname for overflow testing',currentHP:index===0?0:copy.currentHP,position:undefined}));
   state={...state,combatants:[...state.combatants,...duplicate],initiative:[...state.initiative,...duplicate.map(c=>({id:c.id,combatantIds:[c.id],initiative:1}))]};
 }
 const active=state.initiative[state.turn.slotIndex].combatantIds[0];
 let lobby={owners:{[active]:'gm','visual-trainer':'trainer-member'},ready:{}};
 if(role==='completed')state=completeEncounter(state,state.version);
 if(flow||['archive-player','solo-setup','multi-setup','legacy-multi'].includes(role))state={...setup,campaignId:'fixture'};
 if(multiFlow)lobby={owners:{},ready:{}};
 let ready={};
 if(v2){
   roster[0].memberId='gm';
   for(const index of [1,2])roster.push({...roster[0],id:roster[0].id.slice(0,-1)+index,data:{...roster[0].data,given_name:'Fixture Pokémon '+index}});
   state=createV2Encounter('fixture',id,'wild',123);
   const apply=(command,faces=[])=>{state=applyV2Combat(state,state.version,command,{registry,roster},faces).result.state;};
   apply({action:'register',side:0,selection:{kind:'roster',pokemonId:roster[0].id}});
   apply({action:'register',side:0,selection:{kind:'roster',pokemonId:roster[1].id},reserve:true});
   apply({action:'register',side:1,selection:{kind:'species',speciesId:'bulbasaur'}});
   if(v2Adventure)state=applyV2Combat(state,state.version,{action:'register',side:1,selection:{kind:'species',speciesId:'bulbasaur'}},{registry,roster}).result.state;
   if(role==='v2-active'){
     apply({action:'register',side:0,selection:{kind:'roster',pokemonId:roster[2].id}});
     apply({action:'encounter-policy',policies:{allowAdditionalDeployment:true,spawnCells:{'side-0':[{x:0,y:15,elevation:0}]}}});
     apply({action:'configure',dice:'physical'});
     apply({action:'start'},[20,15,1]);
     apply({action:'configure',dice:'digital'});
   }
   if(role==='v2-pending'){
     apply({action:'configure',dice:'physical'});
     apply({action:'start'},[1,20]);
     apply({action:'ruling',actorId:'generated-1-0',targetId:roster[0].id,moveId:'struggle',amount:99,reason:'Browser fixture'});
     apply({action:'configure',dice:'digital'});
   }
 }
 const stored=flow?JSON.parse(sessionStorage.getItem('rf1-encounter')??'null'):null;
 if(stored){state=stored.state;lobby=stored.lobby;}
 const saveFixture=()=>{if(flow)sessionStorage.setItem('rf1-encounter',JSON.stringify({state,lobby}));};
 const events=[];
 let updatedAt=new Date(1000).toISOString(),archivedAt=null,olderPayload;
 const payload=()=>({id,...(v2Adventure&&{adventure:{id:'origin',runId:'run',visitId:'visit',title:'The tower entrance'}}),state:v2?publicV2Encounter(state):state,version:state.version,lobby:v2?(v2Multi?v2Lobby(state,ready):null):['sandbox','solo-setup','legacy-multi','flow-solo'].includes(role)?null:role==='multi-setup'?{owners:{},ready:{}}:lobby,events,updatedAt,archivedAt});
 window.toggleRemoteArchive=archive=>{olderPayload=payload();updatedAt=new Date(Date.parse(updatedAt)+1000).toISOString();archivedAt=archive?updatedAt:null;};
 window.staleArchiveReply=false;
 window.pollMetrics={started:0,active:0,peak:0};
 window.pollDelay=0;
 window.pollFailure=false;
 window.commands=[];
 window.requests=[];
 window.moveRemoteTrainer=()=>{state={...state,version:state.version+1,combatants:state.combatants.map(actor=>actor.id==='visual-trainer'?{...actor,position:{x:10,y:15,elevation:0}}:actor)};};
 window.advanceRemote=()=>{state={...state,version:state.version+1};return state.version;};
 window.remoteReadyV2Guest=()=>{
   if(!v2Multi)throw Error('V2 multiplayer fixture required');
   const guest={...roster[0],id:'guest-v2-pokemon',trainerId:'guest-v2-trainer',trainerName:'Guest trainer',memberId:'guest'};
   const principal={memberId:'guest',player:true,manager:false,automated:false};
   const command={action:'register',side:0,selection:{kind:'roster',pokemonId:guest.id}};
   const reason=authorizeV2(publicV2Encounter(state),v2Lobby(state,ready),principal,command,'guest');
   if(reason)throw Error(reason);
   roster.push(guest);
   state=applyV2Combat(state,state.version,command,{registry,roster}).result.state;
   const denied=authorizeV2(publicV2Encounter(state),v2Lobby(state,ready),principal,{action:'ready',ready:true});
   if(denied)throw Error(denied);
   ready={...ready,guest:true};
   state={...state,version:state.version+1};
 };
 window.remoteReadyGuest=()=>{
   const guest={...roster[0],id:'guest-pokemon',trainerId:'guest-trainer',trainerName:'Guest trainer',memberId:'guest'};
   const principal={memberId:'guest',player:true,manager:false,automated:false};
   const command={action:'register',side:0,selection:{kind:'roster',pokemonId:guest.id}};
   const reason=authorizeMultiplayer(state,lobby,principal,command,'guest');
   if(reason)throw Error('Remote guest registration denied: '+reason);
   state=applyCombat(state,registry,command,[guest],'normal',false).result.state;
   lobby={owners:{...lobby.owners,[guest.id]:'guest','trainer-guest-trainer':'guest'},ready:{...lobby.ready,guest:false}};
   lobby=setReady(state,lobby,principal,true);
   state={...state,version:state.version+1};
   saveFixture();
   return {version:state.version,lobby};
 };
 window.changeTarget=(fainted)=>{
  state={...state,version:state.version+1,combatants:state.combatants.map(actor=>actor.id===active?actor:{...actor,
   position:{x:40,y:40,elevation:0},currentHP:fainted?0:actor.currentHP})};
 };
 window.remoteAttack=(moveId, copies=1)=>{
   const target=state.combatants.find(actor=>actor.id!==active);
   const {result,rolls}=applyCombat(state,registry,{action:'attack',actorId:active,targetId:target.id,moveId},[],'normal',false);
   state=result.state;
   const displayed=Array.from({length:copies},()=>rolls).flat();
   events.push({kind:'attack',version:state.version,details:{message:result.message,rolls:displayed}});
   return displayed.length;
 };
 window.fetch=async (url,config)=>{
   if(String(url).startsWith('/api/'))window.requests.push({url,method:config?.method??'GET'});
   if(String(url).endsWith('/members'))return Response.json((multiFlow||v2Multi)?[{id:'gm',name:'Test trainer',status:'active',isPlayer:true,isDm:true},{id:'guest',name:'Guest trainer',status:'active',isPlayer:true}]:[{id:'trainer-member',image:'/fixture-avatar.svg'}]);
   if(!String(url).endsWith('/'+id))return realFetch(url,config);
   if(role==='unavailable'||role?.startsWith('http-'))return Response.json({error:'Unavailable'},{status:role==='unavailable'?404:Number(role.slice(5))});
   if(role==='malformed')return Response.json({...payload(),state:{...state,campaignId:'unrelated'}});
   if(flow&&location.pathname.endsWith('/battle')&&query.get('encounter')!==id)return Response.json({error:'Wrong route'},{status:404});
   if(config?.method==='POST'){
     const body=JSON.parse(config.body);
     window.commands.push(flow?{...body.command,expectedVersion:body.expectedVersion}:body.command);
     if(window.rejectMove||body.expectedVersion!==state.version)return Response.json({error:'Conflict'},{status:409});
     try{
       if(v2){
        if(body.command.action==='start'){
          const denied=authorizeV2(publicV2Encounter(state),v2Multi?v2Lobby(state,ready):null,{memberId:'gm',player:true,manager:true,automated:false},body.command);
          if(denied)throw Error(denied);
        }
        if(body.command.action==='ready'){
          ready={...ready,gm:body.command.ready};
          state={...state,version:state.version+1};
          return Response.json({...payload(),message:'Readiness saved'});
        }
        const {result,rolls}=applyV2Combat(state,state.version,body.command,{registry,roster},body.faces);
        state=result.state;
        if(state.status==='setup'&&body.command.action==='register')ready={gm:false};
        return Response.json({...payload(),message:result.message,rolls});
       }
       if(multiFlow){
        const principal={memberId:'gm',player:true,manager:true,automated:false};
        if(body.command.action==='ready'){
         lobby=setReady(state,lobby,principal,body.command.ready);
         state={...state,version:state.version+1};
         saveFixture();
         return Response.json({...payload(),message:'Readiness saved'});
        }
        const reason=authorizeMultiplayer(state,lobby,principal,body.command,body.command.selection?.kind==='roster'?'gm':undefined);
        if(reason)throw Error(reason);
       }
       const {result,rolls}=applyCombat(state,registry,body.command,roster,'normal',false);
       if(multiFlow&&body.command.selection?.kind==='roster'){
        lobby={owners:{[roster[0].id]:'gm','trainer-test-trainer':'gm'},ready:{gm:false}};
       }
       state=result.state;
       saveFixture();
       if(window.loseStart&&body.command.action==='start')return Response.json({error:'Reply lost'},{status:500});
       return Response.json({...payload(),message:result.message,rolls});
     }catch(e){return Response.json({error:e.message},{status:400});}
   }
   if(window.pollFailure)throw new TypeError("Fixture disconnected");
   if(window.pollDelay){
    const metrics=window.pollMetrics;
    metrics.started++;metrics.active++;metrics.peak=Math.max(metrics.active,metrics.peak);
    try{await new Promise((resolve,reject)=>{
      const timer=setTimeout(resolve,window.pollDelay);
      config?.signal?.addEventListener('abort',()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'));},{once:true});
    });}finally{metrics.active--;}
   }
   return Response.json(window.staleArchiveReply?olderPayload:payload());
 };
 const root=createRoot(document.querySelector('#root'));
 window.unmountBattle=()=>root.unmount();
 root.render(React.createElement(Battle,{entry:role==='sandbox'?'sandbox':role==='recovery'?'recovery':'saved',campaignId:'fixture',campaignActive:role!=='inactive-campaign',encounterTarget:role==='sandbox'?null:destination?query.get('encounter'):id,memberId:manager?'gm':'player',manager,player:true,multiplayer:!['sandbox','solo-setup','flow-solo','v2-solo','v2-active','v2-pending','v2-adventure'].includes(role),canCreate:manager,initialGmDrawer:role==='gm-drawer',dmMode:v2Adventure?'automated':'human',initial:role==='sandbox'?state:{...setup,campaignId:'fixture'},campaignName:'Verdant Crossing',roster}));
});
`);
const config={mode:'production',optimization:{minimize:false},entry,output:{path:temp,filename:'bundle.js'},resolve:{extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules'],alias:{'@/services/campaign-characters$':noop,'@/services/campaign-permissions$':noop,'crypto$':noop,'@/lib/require-session$':noop,'next/router$':router,'next/link$':link,'next/head$':noop,'next-auth/react$':noop,'@':path.join(root,'src')}},module:{rules:[{test:/\.tsx?$/,include:path.join(root,'src'),use:loader}]}};
const styles=['game.css','campaign-hq.css','collection.css','battle-preparation.css','combat-immersive.css'].map(n=>fs.readFileSync(path.join(root,'src/styles',n),'utf8')).join('\n');
const html='<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}button{font:inherit}a{color:inherit;text-decoration:none}'+styles+'</style><div id="root" class="game-layout"></div><script src="/bundle.js"></script>';
const svg=color=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="'+color+'"/></svg>';
const server=http.createServer((req,res)=>{if(req.url==='/fixture-avatar.svg'){res.setHeader('content-type','image/svg+xml');res.end(svg('#12e8c8'));return;}if(req.url==='/bundle.js'){res.setHeader('content-type','text/javascript; charset=utf-8');fs.createReadStream(path.join(temp,'bundle.js')).pipe(res);}else if(/^\/data\/[a-z_]+\.json$/.test(req.url)){res.setHeader('content-type','application/json');fs.createReadStream(path.join(root,'public',req.url.slice(1))).pipe(res);}else if(req.url.startsWith('/game/')){res.statusCode=404;res.end();}else{res.setHeader('content-type','text/html; charset=utf-8');res.end(html);}});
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
  let seq=0;const waiting=new Map();ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.method==='Fetch.requestPaused'){
    const image=msg.params.request.url.endsWith('/4.png');
    void cdp('Fetch.fulfillRequest',{requestId:msg.params.requestId,responseCode:image?200:404,responseHeaders:[{name:'Content-Type',value:'image/svg+xml'}],body:Buffer.from(image?svg('#fb26bf'):'').toString('base64')});
  }if(msg.method==='Runtime.exceptionThrown')console.error(msg.params.exceptionDetails.exception?.description??msg.params.exceptionDetails.text);if(waiting.has(msg.id)){const {resolve,reject}=waiting.get(msg.id);waiting.delete(msg.id);if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);}});
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;waiting.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const js=async expression=>{const out=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(out.exceptionDetails)throw Error(out.exceptionDetails.text);return out.result.value;};
  async function waitFor(expr){for(let i=0;i<100;i++){if(await js(expr))return;await sleep(75);}throw Error('Timed out: '+expr+' '+await js("JSON.stringify({error:document.querySelector('[role=alert]')?.textContent,feedback:document.querySelector('.prep-map-feedback')?.textContent,drop:document.querySelector('[data-drop]')?.dataset,commands:window.commands,lastCommand:window.lastCommand,active:document.activeElement?.outerHTML.slice(0,250),tokens:Array.from(document.querySelectorAll('.prep-map-dialog [data-tile] .prep-map-token')).map(t=>t.parentElement.dataset.tile)})"));}
  const click=expr=>js('('+expr+').click()');
  await cdp('Runtime.enable');
  await cdp('Fetch.enable',{patterns:[{urlPattern:'https://raw.githubusercontent.com/PokeAPI/sprites/*'}]});
  await cdp('Page.bringToFront');
  const key=async (key,code,keyCode)=>{for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:keyCode});};
  let visit=0;
  async function load(role,width,height) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    const url=origin+'/?role='+role+'&visit='+ ++visit+(role==='sandbox'?'&encounter=sandbox':'');
    await cdp('Page.navigate',{url});
    await waitFor("location.href==="+JSON.stringify(url)+" && !!document.querySelector("+JSON.stringify(role==='unavailable'?'[role=alert]':(role==='archive-player'||role==='flow-solo'||role.startsWith('v2-'))?'main .hud-header':'.hud-tiles')+")");
    if(role!=='unavailable')await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))');
  }
  const button=label=>"Array.from(document.querySelectorAll('button')).find(b=>!b.closest('[hidden]')&&b.textContent.trim()==="+JSON.stringify(label)+")";
  for (const role of ['multi-setup','solo-setup']) {
    await cdp('Page.navigate',{url:origin+'/?role='+role});
    await waitFor("document.body.textContent.includes('No trainers have registered') || document.body.textContent.includes('Prepare for battle')");
    assert.equal(await js("document.body.textContent.includes('ENCOUNTER BUILDER')"),false,role+' must not render sandbox preparation');
    assert.equal(await js("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim().startsWith('Begin encounter'))"),false);
    if(role==='solo-setup'){
      assert.equal(await js("document.body.textContent.includes('No eligible campaign')"),true);
      assert.equal(await js(button('Start battle')+'.disabled'),true);
    }
  }
  console.log('Explicit saved solo and multiplayer preparation entry passed');
  for(const mode of ['solo','multi']){
    await cdp('Page.navigate',{url:origin+'/?role=create-'+mode});
    await waitFor("!!("+button('Create New Encounter')+")");
    await click(button('Create New Encounter'));
    await click(button('Create encounter'));
    const savedUrl=origin+'/campaigns/fixture/battle?encounter=12000000-0000-4000-8000-000000000000';
    await waitFor("location.href==="+JSON.stringify(savedUrl)+" && document.body.textContent.includes('Prepare for battle')");
    assert.equal(await js("window.requests.some(r=>r.method==='GET'&&r.url==='/api/campaigns/fixture/encounters/12000000-0000-4000-8000-000000000000')"),true);
    if(mode==='solo'){
      await click(button('Add active Pokémon'));
      await waitFor("window.commands.length===1 && document.body.textContent.includes('Preparation saved.')");
      await click(button('Add opponent'));
      await waitFor("!!("+button('Start battle')+") && !("+button('Start battle')+").disabled");
      await js('window.rejectMove=true');
      await js('(()=>{const start='+button('Start battle')+';start.click();start.click();})()');
      await waitFor("document.body.textContent.includes('409: Conflict')");
      assert.equal(await js("window.commands.filter(c=>c.action==='start').length"),1);
      await js('window.rejectMove=false;window.loseStart=true');
      await click(button('Start battle'));
      await waitFor("!!document.querySelector('.hud-tiles')");
      assert.equal(await js("window.commands.at(-1).expectedVersion > 0"),true);
      assert.equal(await js("window.commands.filter(c=>c.action==='start').length"),2,'No automatic resend after a lost response');
    }else{
      assert.equal(await js(button('Start Encounter')+'.disabled'),true);
      await click("document.getElementById('prep-team-action')");
      await waitFor("!!document.querySelector('.prep-picker article')");
      await click("Array.from(document.querySelectorAll('.prep-picker article button')).find(b=>b.textContent.trim()==='Active')");
      await waitFor("document.querySelector('dialog[open]').textContent.includes('Active 1/1')");
      await key('Escape','Escape',27);
      await waitFor("!document.querySelector('dialog[open]')");
      await click(button('Ready Up'));
      await waitFor("document.querySelector('.prep-launch').textContent.includes('1 of 1 trainers ready')");
      assert.equal(await js(button('Start Encounter')+'.disabled'),true,'One registered player must not launch multiplayer combat');
      await js('window.remoteReadyGuest()');
      await waitFor("document.querySelector('.prep-launch').textContent.includes('2 of 2 trainers ready')");
      await click(button('Add enemy'));
      await waitFor("!!document.querySelector('dialog[open] .prep-species')");
      await click("document.querySelector('dialog[open] .prep-species')");
      await click(button('Add selected opponent'));
      await waitFor("!!("+button('Start Encounter')+") && !("+button('Start Encounter')+").disabled");
      await click(button('Start Encounter'));
      await waitFor("!!document.querySelector('.hud-tiles')");
      assert.equal(await js("window.commands.at(-1).action"),'start');
    }
    await cdp('Page.reload');
    await waitFor("location.href==="+JSON.stringify(savedUrl)+" && !!document.querySelector('.hud-tiles')");
    await js('history.back()');
    await waitFor("!!("+button('Create New Encounter')+")");
    await js('history.forward()');
    await waitFor("location.href==="+JSON.stringify(savedUrl)+" && !!document.querySelector('.hud-tiles')");
  }
  for(const [role, message] of [['legacy-multi','Multiplayer battle unavailable'],['inactive-campaign','read-only'],['http-401','Battle unavailable'],['http-403','Battle unavailable'],['http-404','Battle unavailable'],['http-500','Battle unavailable'],['malformed','Battle unavailable']]){
    await cdp('Page.navigate',{url:origin+'/?role='+role});
    await waitFor("document.body.textContent.includes("+JSON.stringify(message)+")");
    assert.equal(await js("document.body.textContent.includes('ENCOUNTER BUILDER')"),false);
    assert.equal(await js("window.commands.length"),0);
  }
  await cdp('Page.navigate',{url:origin+'/?role=recovery'});
  await waitFor("document.body.textContent.includes('Reopen last saved battle')");
  assert.equal(await js("window.requests.length"),0);
  assert.equal(await js("document.body.textContent.includes('ENCOUNTER BUILDER')"),false);
  console.log('Created exact-ID entry, solo and multiplayer persisted start, readiness, stale recovery, refresh, history, inactive campaign and failed lookup fixtures passed');
  async function checkRosterContrast(){
    await waitFor("!!document.querySelector('.prep-roster-select option')");
    const ratios=await js(`Array.from(document.querySelectorAll('.prep-roster-select, .prep-roster-select option'), node=>{
      const toLuminance=color=>color.match(/\\d+/g).slice(0,3).map(n=>Number(n)/255)
        .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
        .reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
      const style=getComputedStyle(node);
      const levels=[toLuminance(style.color),toLuminance(style.backgroundColor)].sort((a,b)=>b-a);
      return (levels[0]+.05)/(levels[1]+.05);
    })`);
    assert(ratios.length>1);
    assert(ratios.every(ratio=>ratio>=4.5),JSON.stringify(ratios));
  }
  await js("sessionStorage.removeItem('rf1-encounter');true");
  await load('flow-solo',390,844);
  await checkRosterContrast();
  for(const role of ['v2-solo','v2-multi']){
    await load(role,1280,800);
    await waitFor("!!document.querySelector('[aria-label=\"Pokémon-only battle preparation\"]')");
    await checkRosterContrast();
    await click(button('Add active Pokémon'));
    await waitFor("document.body.innerText.includes('3/6 selected · 2 active')");
    if(role==='v2-multi'){
      await click(button('Ready up'));
      await waitFor("window.commands.some(command=>command.action==='ready')");
      assert.equal(await js(button('Start battle')+'.disabled'),true,'A single ready player cannot start multiplayer');
      await js('window.remoteReadyV2Guest()');
    }
    await waitFor("[...document.querySelectorAll('button')].some(b=>b.textContent==='Start battle'&&!b.disabled)");
    await click(button('Start battle'));
    await waitFor("document.querySelectorAll('.hud-slot-member').length==="+(role==='v2-multi'?4:3));
    assert.equal(await js("document.querySelector('[aria-label=\"Initiative order\"]').innerText.includes('Test trainer')"),true);
    assert.equal(await js("[...document.querySelectorAll('.hud-slot-member strong')].some(node=>node.textContent==='Test trainer')"),false);
  }
  for(const width of [1440,390]){
    await load('v2-adventure',width,844);
    await waitFor("!!("+button('Begin Battle')+")");
    await checkRosterContrast();
    assert.equal(await js("!!("+button('Add opponent')+")"),false);
    assert.equal(await js("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),true);
    await click(button('Add active Pokémon'));
    await waitFor("!("+button('Begin Battle')+").disabled");
    assert.equal(await js("Array.from(document.links).some(a=>a.textContent==='Return to Adventure'&&a.href.endsWith('/adventure'))"),true);
  }
  console.log('Linked automated preparation shows team selection and Begin Battle at desktop and mobile.');
  await load('v2-active',1280,800);
  await waitFor("!!"+button('Switch / deploy'));
  await click(button('Switch / deploy'));
  await waitFor("!!"+button('Deploy Fixture Pokémon 1'));
  await click(button('Deploy Fixture Pokémon 1'));
  await waitFor("document.body.innerText.includes('Enters round 2')");
  assert.equal(await js("window.commands.some(command=>command.action==='deploy')"),true);
  await load('v2-pending',390,844);
  await waitFor("document.body.innerText.includes('Pending replacements')");
  await click(button('Replace for free'));
  await waitFor("document.body.innerText.includes('Enters round 2')");
  assert.equal(await js("window.commands.some(command=>command.action==='replace-fainted')"),true);
  console.log('V2 solo and multiplayer preparation, two allied initiative entries, Pokémon-only rendering, additional deployment and mobile free replacement passed.');
  if(process.env.RF1_PREPARATION_ONLY)return;
  if(process.env.UX9_POLL_PROFILE){
    await load('gm',1440,900);
    await js('window.pollDelay=1600');
    await new Promise(resolve=>setTimeout(resolve,5600));
    const metrics=await js('JSON.stringify(window.pollMetrics)');
    console.log('1440x900 active battle; 1600 ms response delay; 5600 ms sample: '+metrics);
    if(process.env.UX9_POLL_PROFILE==='assert'){
      assert.equal(JSON.parse(metrics).peak,1);
      await js('window.unmountBattle()');
      await waitFor('window.pollMetrics.active===0');
      await new Promise(resolve=>setTimeout(resolve,1200));
      assert.equal(await js('window.pollMetrics.started'),JSON.parse(metrics).started);
      console.log('Unmount aborted in-flight work and left no timer requests.');
    }
    return;
  }
  async function verifyCompactSettings(){
  await load('gm',844,390);
  await click("document.querySelector('.combat-lifecycle summary')");
  const settings=button('Display settings');
  await js('('+settings+').focus()');await click(settings);
  await waitFor("!!document.querySelector('dialog[open].combat-settings')");
  const modal=await cdp('Accessibility.getFullAXTree');
  assert.ok(modal.nodes.some(node=>node.role.value==='dialog'&&node.name?.value==='Battle settings'));
  await key('Tab','Tab',9);
  assert.equal(await js("!!document.activeElement.closest('dialog[open]')"),true);
  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await js("getComputedStyle(document.activeElement).transitionDuration"),'0s');
  await cdp('Emulation.setEmulatedMedia',{features:[]});
  await key('Escape','Escape',27);
  await waitFor("!document.querySelector('dialog[open]')");
  await waitFor("document.activeElement.textContent.trim()==='Display settings'");
  await js('window.pollFailure=true');
  await waitFor("document.body.textContent.includes('Reconnecting.')");
  await js('window.pollFailure=false');
  await waitFor("!document.body.textContent.includes('Reconnecting.')");
  console.log('Battle Settings accessible name, Tab, Escape, focus return, reduced motion and reconnect passed');
  }
  if(process.env.UX9_FOCUS_ONLY){await verifyCompactSettings();return;}
  for(const width of viewports.widths){
    for(const height of viewports.heights(width)){
      await load('gm',width,height);
      const geometry=await js("Object.fromEntries(['.hud-grid','.hud-tiles','.hud-actions','[data-combat-position]','.hud-field','.hud-center'].map(q=>[q,document.querySelector(q).getBoundingClientRect().toJSON()]))");
      assert.equal(await js("(()=>{const view=document.querySelector('.hud-grid').getBoundingClientRect(),map=document.querySelector('.hud-tiles').getBoundingClientRect(),bar=document.querySelector('.hud-actions').getBoundingClientRect(),tile=document.querySelector('[data-combat-position]').getBoundingClientRect();return map.top>=view.top-1 && map.bottom<=view.bottom+2 && map.width<=view.width+1 && bar.top>=view.bottom && bar.bottom<=innerHeight && Math.abs(tile.width-tile.height)<1 && document.documentElement.scrollWidth<=document.documentElement.clientWidth})()"),true,width+'x'+height+' '+JSON.stringify(geometry));
      assert.equal(await js("document.querySelectorAll('[data-combat-position]').length"),225);
      if(height<=540){
        assert.ok(geometry['.hud-tiles'].width>=90,'readable fitted map '+width+'x'+height+' '+geometry['.hud-tiles'].width);
        assert.equal(await js("(()=>{const strip=document.querySelector('.combat-direct-actions').getBoundingClientRect();return strip.right<=innerWidth&&strip.bottom<=innerHeight&&strip.height>80&&document.querySelector('.hud-rosters').getBoundingClientRect().right<=strip.left})()"),true);
      }
      if(height<=540&&process.env.UX9_SCREENSHOTS){
        const {data}=await cdp('Page.captureScreenshot',{format:'png'});
        fs.writeFileSync(path.join(process.env.UX9_SCREENSHOTS,'ux9-hud-'+width+'x'+height+'.png'),Buffer.from(data,'base64'));
      }
      assert.equal(await js("document.querySelectorAll('[aria-current=step]').length"),1);
      assert.equal(await js("!document.querySelector('.combat-panel')"),true);
      assert.equal(await js("(()=>{const [zoom,map,roster]=['.hud-zoom','.hud-map-options','.hud-rosters'].map(q=>document.querySelector(q).getBoundingClientRect());const fit=document.querySelector('[aria-label=\\\"Fit to View\\\"]');return zoom.right<=map.left && map.right<=roster.left && fit.scrollWidth<=fit.clientWidth && getComputedStyle(fit).whiteSpace==='nowrap'})()"),true,'toolbar '+width+'x'+height);
      if(width<=390){
        const hud=await js("document.querySelector('.hud-actions').getBoundingClientRect().height");
        assert.ok(hud>=80&&hud<=100,'mobile HUD '+hud+'px at '+width+'x'+height);
        assert.equal(await js("Array.from(document.querySelectorAll('.combat-economy [role=img]')).map(el=>el.getAttribute('aria-label').split(' ').slice(0,-1).join(' ')).join(',')"),'Action,Bonus action,Reaction');
        console.log(width+'x'+height+' mobile HUD '+hud+'px');
      }
    }
    console.log(width+'px at requested heights passed');
  }
  await load('gm',390,768);
  const mapWidth=()=>js("document.querySelector('.hud-tiles').clientWidth");
  const fitted=await mapWidth();
  await click("document.querySelector('[aria-label=\"Zoom in\"]')");
  await waitFor("document.querySelector('.hud-tiles').clientWidth>"+fitted);
  await click("document.querySelector('[aria-label=\"Zoom out\"]')");
  await waitFor("document.querySelector('.hud-tiles').clientWidth==="+fitted);
  await click(button('Fit'));
  const active="document.querySelector('[data-drag-source=true]')";
  const center=selector=>js("(()=>{const box=("+selector+").getBoundingClientRect();return {x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)}})()");
  async function move(from,to,touch) {
    const start=await center(from), end=await center(to);
    if(touch){
      await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
      await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[end]});
      await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
      await cdp('Input.dispatchMouseEvent',{type:'mousePressed',...start,button:'left',buttons:1,clickCount:1});
      await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...end,button:'none',buttons:1});
      await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',...end,button:'left',buttons:0,clickCount:1});
    }
  }
  assert.equal(await js("document.querySelector('.hud-turn-label').textContent"),'Your turn');
  await click("document.querySelector('[aria-current=step]')");
  await waitFor("!!document.querySelector('.combat-inspection')");
  await key('Escape','Escape',27);
  await waitFor("!document.querySelector('.combat-inspection')");
  await waitFor("!!document.querySelector('.combat-action-card')");
  await click("Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>!b.disabled)");
  await waitFor("!!document.querySelector('.combat-targeting')");
  assert.equal(await js("!document.querySelector('[data-drag-source=true]')&&window.commands.length===0"),true);
  await key('Escape','Escape',27);
  await waitFor("!document.querySelector('.combat-targeting')");
  const destination="Array.from(document.querySelectorAll('[data-reachable=true][data-token=false]')).filter(b=>!(b.dataset.combatPosition.includes('15,15'))).sort((a,b)=>Math.hypot(...a.dataset.combatPosition.split(',').slice(0,2).map(Number))-Math.hypot(...b.dataset.combatPosition.split(',').slice(0,2).map(Number)))[0]";
  const desired=await js(destination+'.dataset.combatPosition');
  await move(active,destination,true);
  await waitFor('window.commands.length===1');
  await waitFor(active+'?.dataset.combatPosition==='+JSON.stringify(desired));
  assert.equal(await js("window.commands[0].action"),'move');
  await move(active,active,false);
  assert.equal(await js('window.commands.length'),1);
  await click(button('Switch'));
  await waitFor("document.querySelector('[aria-label=\"Reserve team\"]')?.textContent.includes('No reserve')");
  await key('Escape','Escape',27);
  await click(button('More'));
  await click(button('Log'));
  await waitFor("!document.querySelector('.hud-history').hidden");
  await key('Escape','Escape',27);
  await click(button('More'));
  await click(button('GM'));
  await waitFor("!!document.querySelector('.combat-gm-operations')");
  await key('Escape','Escape',27);
  await waitFor("!document.querySelector('.combat-gm-operations')");
  await load('gm-drawer',1440,900);
  await waitFor("!!document.querySelector('.hud-dm')");
  const boardBeforeClosing=await js("JSON.stringify(document.querySelector('.hud-tiles').getBoundingClientRect())");
  assert.equal(await js("document.querySelector('.hud-dm').getBoundingClientRect().bottom <= document.querySelector('.combat-direct-actions').getBoundingClientRect().top"),true);
  await key('Escape','Escape',27);
  await waitFor("!document.querySelector('.hud-dm')");
  assert.equal(await js("JSON.stringify(document.querySelector('.hud-tiles').getBoundingClientRect())"),boardBeforeClosing);
  await waitFor("document.activeElement.matches('[data-gm-focus-return]')");
  console.log('GM deep link, drawer containment, stable board and Escape focus passed');
  await load('archive-player',390,768);
  const archiveUrl=await js('location.href');
  await js('window.toggleRemoteArchive(true)');
  await waitFor("document.body.textContent.includes('Encounter archived')");
  await js('window.staleArchiveReply=true');
  await new Promise(resolve=>setTimeout(resolve,1200));
  assert.equal(await js("document.body.textContent.includes('Encounter archived')"),true);
  assert.equal(await js('window.commands.length'),0);
  await js('window.staleArchiveReply=false;window.toggleRemoteArchive(false)');
  await waitFor("!document.body.textContent.includes('Encounter archived')");
  assert.equal(await js('location.href'),archiveUrl);
  assert.equal(await js('window.commands.length'),0);
  console.log('Remote preparation archive, older poll rejection and same-ID restore passed');
  await verifyCompactSettings();


  await load('gm',1440,900);
  const opponent="document.querySelector('[data-token=true]:not([data-active=true])')";
  await move(active,opponent,false);
  await move(active,"document.querySelector('.hud-header h1')",false);
  assert.equal(await js('window.commands.length'),0);
  await js('window.rejectMove=true');
  const original=await js(active+'.dataset.combatPosition');
  await move(active,destination,false);
  await waitFor("document.querySelector('.combat-error')?.textContent.includes('Conflict')");
  await waitFor(active+'?.dataset.combatPosition==='+JSON.stringify(original));
  assert.equal(await js('window.commands.length'),1);
  await js('window.rejectMove=false');
  await click("Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>!b.disabled)");
  await waitFor("!!document.querySelector('.combat-targeting')");
  const remoteVersion=await js('window.advanceRemote()');
  await waitFor("!!document.querySelector('.combat-targeting')&&document.querySelector('.combat-lifecycle').textContent.includes("+JSON.stringify('v'+remoteVersion+' ')+")");
  assert.equal(await js('window.commands.length'),1);
  await click("Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>!b.disabled)");
  await click(opponent);
  await waitFor("!!("+button('Use move')+")");
  await click(button('Use move'));
  await waitFor("window.commands.length===2&&window.commands[1].action==='attack'");
  await waitFor("!!document.querySelector('.combat-dice-overlay')");
  assert.equal(await js("window.commands.length"),2);
  const battleActor=await js('window.commands[1].actorId');
  const battleTarget=await js('window.commands[1].targetId');
  await waitFor("!document.querySelector('.combat-dice-overlay') && !!document.querySelector('.combat-remembered-target')");
  await click(button('End Turn'));
  await waitFor("window.commands.length===3 && !document.querySelector('.combat-dice-overlay')");
  assert.equal(await js("!!document.querySelector('.combat-remembered-target')"),false);
  await click(button('End Turn'));
  await waitFor("window.commands.length===4 && !document.querySelector('.combat-dice-overlay') && !!document.querySelector('.combat-remembered-target')");
  assert.equal(await js('window.commands[2].actorId'),battleActor);
  await click("Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>!b.disabled)");
  assert.equal(await js("document.querySelector('.combat-targeting select').value"),battleTarget);
  assert.equal(await js('window.commands.length'),4);
  await load('gm',1440,900);
  await click(button('End Turn'));
  await waitFor('window.commands.length===1');
  assert.equal(await js('window.commands[0].action'),'end-turn');
  console.log('Blocked and outside drops, rejected movement, stale targeting, confirmed attack dice and End Turn passed');
  await load('gm',1440,900);
  await click("document.querySelector('[data-token=true][data-side=side-1]')");
  await waitFor("!!document.querySelector('.combat-remembered-target')");
  const remembered=await js("document.querySelector('[data-target=true]').dataset.combatPosition");
  await click("Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>!b.disabled && b.querySelector('strong').textContent.toLowerCase()==='scratch')");
  await waitFor("!!document.querySelector('.combat-targeting select')?.value");
  const rememberedId=await js("document.querySelector('.combat-targeting select').value");
  assert.equal(await js('window.commands.length'),0);
  assert.equal(await js("document.querySelector('[data-target=true]').dataset.combatPosition"),remembered);
  await key('Escape','Escape',27);
  await js('window.changeTarget(false);true');
  await waitFor("!!document.querySelector('[data-combat-position=\\\"40,40,0\\\"] [data-fainted]')");
  await click("Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>!b.disabled && b.querySelector('strong').textContent.toLowerCase()==='scratch')");
  await waitFor("document.querySelector('.combat-targeting select')?.value==="+JSON.stringify(rememberedId));
  await waitFor("!!("+button('Target out of range')+")");
  assert.equal(await js(button('Target out of range')+'.disabled'),true);
  await js('window.changeTarget(true);true');
  await waitFor("!document.querySelector('.combat-remembered-target') && !!document.querySelector('[data-fainted=true]')");
  assert.equal(await js('window.commands.length'),0);
  console.log('Hostile target reopens by stable ID, survives out-of-range snapshot, and clears on fainting');
  await load('reaction',1440,900);
  const flee="Array.from(document.querySelectorAll('[data-reachable=true][data-token=false]')).sort((a,b)=>Number(a.dataset.combatPosition.split(',')[0])-Number(b.dataset.combatPosition.split(',')[0]))[0]";
  await click(flee);
  await waitFor("!!document.querySelector('[aria-label=\"Opportunity attacks\"]')");
  assert.equal(await js('window.commands.length'),0);
  await click(button('Cancel movement'));
  await waitFor("!document.querySelector('[aria-label=\"Opportunity attacks\"]')");
  await load('gm',1440,900);
  assert.ok(await js("window.remoteAttack(document.querySelector('[data-active=true]').getAttribute('aria-label').includes('Charmander')?'scratch':'tackle')")>0);
  await waitFor("!!document.querySelector('.combat-dice-overlay')");
  assert.equal(await js('window.commands.length'),0);
  for(const [width,height] of [[390,450],[640,320]]){
    await load('gm',width,height);
    await click(button('Settings'));
    await waitFor("!!document.querySelector('.combat-settings')");
    await click("Array.from(document.querySelectorAll('.combat-settings label')).find(l=>l.textContent.includes('Auto-dismiss')).querySelector('input')");
    await click(button('Done'));
    const count=await js("window.remoteAttack(document.querySelector('[data-active=true]').getAttribute('aria-label').includes('Charmander')?'scratch':'tackle',16)");
    assert(count>=16);
    const nextDie="document.querySelector('.combat-dice-actions button')";
    await waitFor("!!("+nextDie+")");
    const inViewport=nextDie+`&&(()=>{const r=(${nextDie}).getBoundingClientRect();
      const panel=document.querySelector('.combat-dice-panel').getBoundingClientRect();
      return r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.top>=panel.top&&r.bottom<=Math.min(innerHeight,panel.bottom)})()`;
    assert.equal(await js(inViewport),true,'Individual replay action fits the viewport');
    for(let i=0;i<count;i++)await click(nextDie);
    await waitFor("document.querySelector('.combat-dice-body').querySelectorAll('svg').length==="+count);
    assert.equal(await js("(()=>{const details=document.querySelector('.combat-dice-body');return details.scrollHeight>details.clientHeight})()"),true);
    assert.equal(await js(inViewport),true,'Results action stays visible while details overflow');
    assert.equal(await js(`document.elementFromPoint(innerWidth/2,(${nextDie}).getBoundingClientRect().top+10)===${nextDie}`),true);
    await js(nextDie+'.focus();true');
    await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});
    await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    await waitFor("!document.querySelector('.combat-dice-overlay')");
    assert.equal(await js('window.commands.length'),0,'Skipping a replay never resubmits the roll');
  }
  console.log('Roster contrast and keyboard dismissal of overflowing shared dice results passed at compact viewports');
  await load('visual',390,768);
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:2,y:2});
  const tokenAt=position=>"[data-combat-position='"+position+"'] .combat-token";
  const spriteSelector=".hud-tiles .combat-token .game-sprite img[src$='/4.png']";
  const fallbackSelector=".hud-tiles .combat-token .game-sprite:has(img[src$='/1.png']) > .game-ball";
  const trainerSelector=tokenAt('10,10,0')+' .game-avatar img';
  const find=selector=>"document.querySelector("+JSON.stringify(selector)+")";
  await waitFor(find(spriteSelector)+"?.naturalWidth>0 && "+find(trainerSelector)+"?.naturalWidth>0 && getComputedStyle("+find(fallbackSelector)+").visibility==='visible'");
  async function settledScreenshot() {
    await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))');
    return cdp('Page.captureScreenshot',{format:'png'});
  }
  const screenshot=await settledScreenshot();
  if(process.env.COMBAT_HUD_SCREENSHOT)fs.writeFileSync(process.env.COMBAT_HUD_SCREENSHOT,Buffer.from(screenshot.data,'base64'));
  const readPixels=async capture=>{const screenshotData=JSON.stringify('data:image/png;base64,'+capture.data);
  return js("(async()=>{const img=new Image();img.src="+screenshotData+";await img.decode();const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);return "+JSON.stringify([spriteSelector,trainerSelector])+".map(q=>{const r=document.querySelector(q).getBoundingClientRect();return Array.from(ctx.getImageData(Math.floor(r.x+r.width/2),Math.floor(r.y+r.height/2),1,1).data)})})()");};
  assert.deepEqual(await readPixels(screenshot),[[251,38,191,255],[18,232,200,255]]);
  assert.equal(await js("(()=>{const sprite="+find(spriteSelector)+",cell=sprite.closest('button');return getComputedStyle(sprite.closest('.combat-token')).opacity==='1' && sprite.getBoundingClientRect().width>=cell.clientWidth*.75 && !cell.matches(':hover')})()"),true);
  assert.equal(await js("Array.from(document.querySelectorAll('[data-reachable=true]')).every(el=>!getComputedStyle(el,'::before').content.includes('?'))"),true);
  await js(find(spriteSelector)+".closest('button').dataset.reachable='true'");
  assert.equal(await js("getComputedStyle("+find(spriteSelector)+".closest('.combat-token')).zIndex==='1' && getComputedStyle("+find(spriteSelector)+".closest('button'),'::before').zIndex==='0'"),true);
  assert.deepEqual(await readPixels(await settledScreenshot()),[[251,38,191,255],[18,232,200,255]]);
  await click(button('Move'));
  assert.deepEqual(await readPixels(await settledScreenshot()),[[251,38,191,255],[18,232,200,255]]);
  await click(button('Move'));
  await click("Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>!b.disabled)");
  await waitFor("!!document.querySelector('.combat-targeting')");
  assert.deepEqual(await readPixels(await settledScreenshot()),[[251,38,191,255],[18,232,200,255]]);
  await key('Escape','Escape',27);
  await js('window.moveRemoteTrainer();true');
  await waitFor(find(tokenAt('10,15,0')+' .game-avatar img')+"?.naturalWidth>0");
  assert.equal(await js("getComputedStyle("+find(tokenAt('10,15,0'))+").opacity"),'1');
  console.log('Idle screenshot pixels matched loaded sprite and trainer avatar; failed image fallback, overlay layers and remote position passed');
  await load('crowded',360,768);
  assert.equal(await js("(()=>{const strip=document.querySelector('.hud-timeline');return strip.scrollWidth>strip.clientWidth && strip.querySelectorAll('[data-defeated=true]').length===1})()"),true);
  console.log('Opportunity prompt, remote dice replay without a command, overflowing initiative and fainted duplicate species passed');
  for(const [width,height] of [[1440,900],[390,768]]){
    for(const role of ['gm','trainer']){
      await load(role,width,height);
      if(width===390&&role==='gm')assert.equal(await js("(()=>{const strip=document.querySelector('.combat-direct-actions');return strip.scrollWidth>strip.clientWidth&&getComputedStyle(strip).overflowX==='auto'})()"),true);
      if(process.env.UX71_SCREENSHOTS){
        const {data}=await cdp('Page.captureScreenshot',{format:'png'});
        fs.writeFileSync(path.join(process.env.UX71_SCREENSHOTS,'ux71-'+role+'-'+width+'.png'),Buffer.from(data,'base64'));
      }
    }
    const attack="document.querySelector('.combat-action-primary')";
    assert.equal(await js(attack+".disabled"),false);
    assert.equal(await js("getComputedStyle("+attack+").backgroundImage.includes('gradient')"),true);
    assert.equal(await js("document.querySelectorAll('.combat-action-primary')[2].disabled"),true);
    console.log(width+'px HUD '+await js("document.querySelector('.hud-actions').getBoundingClientRect().height")+'px and strip '+await js("document.querySelector('.combat-direct-actions').getBoundingClientRect().height")+'px');
    await click(attack);
    await waitFor("!!document.querySelector('[aria-label=\\\"Trainer targeting\\\"]')");
    assert.equal(await js('window.commands.length'),0);
    await click("document.querySelector('[data-side=side-1][data-token=true]')");
    await waitFor("!!("+button('Confirm action')+")");
    await js("("+button('Confirm action')+").click();("+button('Confirm action')+")?.click()");
    await waitFor("window.commands.length===1&&window.commands[0].action==='trainer'");
    await waitFor("!document.querySelector('.combat-dice-overlay')&&document.querySelector('.combat-action-primary').textContent.includes('Action already spent')");
    await click(button('End Turn'));
    await waitFor("!document.querySelector('.combat-action-primary')?.textContent.includes('Unarmed strike')");
  }
  await load('player',390,768);
  assert.equal(await js("Array.from(document.querySelectorAll('.combat-action-primary')).every(button=>button.disabled)"),true);
  assert.equal(await js(button('End Turn')+'.disabled && !document.querySelector("[data-drag-source=true]") && !('+button('GM')+')'),true);
  await click(button('More'));
  assert.equal(await js('!('+button('GM')+')'),true);
  await key('Escape','Escape',27);
  await click("document.querySelector('.combat-lifecycle summary')");
  await click(button('Display settings'));
  await waitFor("document.querySelector('dialog[open].combat-settings')?.textContent.includes('Animate dice')");
  assert.equal(await js("!document.querySelector('dialog[open].combat-settings').textContent.includes('Enemy difficulty')"),true);
  await load('sandbox',1440,900);
  assert.equal(await js("document.querySelector('.combat-lifecycle').textContent.includes('Local sandbox')"),true);
  assert.equal(await js('window.requests.length'),0,'Explicit sandbox never fetches or writes encounter API state');
  const finishedUrl=origin+'/?role=completed&visit='+ ++visit;
  await cdp('Page.navigate',{url:finishedUrl});
  await waitFor("Array.from(document.querySelectorAll('a')).some(link=>link.textContent==='View Results'&&link.getAttribute('href')==='/campaigns/fixture/encounters/12000000-0000-4000-8000-000000000000/results')");
  assert.equal(await js("!document.querySelector('.immersive-combat')&&window.commands.length===0"),true);
  await load('unavailable',390,768);
  assert.equal(await js("document.body.textContent.includes('Battle unavailable') && !document.querySelector('.hud-tiles')"),true);
  console.log('Initiative, inspection, targeting cancellation, touch movement, same tile, reserves, log, GM access and route recovery passed');
 } finally {
   if(ws)ws.close();
   chrome.kill();
   server.close();
   if(chrome.exitCode===null&&chrome.signalCode===null)await Promise.race([new Promise(resolve=>chrome.once('exit',resolve)),sleep(1000)]);
   try{fs.rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:100});}catch{}
 }
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1});
