import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {io as createClient} from 'socket.io-client';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

// Load the TS server module with the same compiler already used by repository tests.
// Resolve its Next.js @/ alias without adding a runtime dependency.
const require=createRequire(import.meta.url);
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
  fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,file);
const Module=require('node:module'),resolve=Module._resolveFilename;
Module._resolveFilename=function(request,parent,...args){
  if(request==='@/lib/realtime-protocol')request=path.resolve('src/lib/realtime-protocol.ts');
  return resolve.call(this,request,parent,...args);
};
const {createRealtimeServer}=require('../src/server/realtime-core.ts');

const campaignId='00000000-0000-4000-8000-000000000091';
const origin='http://127.0.0.1';
const profiles=['host','player-two','player-three'].map(name=>({
  userId:`user-${name}`,memberId:`member-${name}`,token:`disposable-session-${name}`,
}));
const sessions=new Map(profiles.map(profile=>[profile.token,profile]));
const players=profiles.map((profile,index)=>({memberId:profile.memberId,player:profile.memberId,pokemonId:`pokemon-${index}`,
  pokemon:['Pikachu','Eevee','Squirtle'][index],number:[25,133,7][index],area:'landing',x:index*2,y:0,sequence:0,own:false}));
const authority={runId:'fixture-run',visitId:'fixture-visit',intervalMs:1000,expiresAfterSeconds:12,players};
const snapshot=profile=>{const list=authority.players.map(player=>({...player,own:player.memberId===profile.memberId}));return {...structuredClone(authority),players:list,self:list.find(player=>player.own),revision:Math.max(...list.map(player=>player.sequence))};};
function requestCookies(request){
  const header=request.headers.cookie;
  const cookie=Array.isArray(header)?header.join('; '):header;
  return Object.fromEntries(String(cookie??'').split(';').map(part=>part.trim()).filter(Boolean).map(part=>{
    const separator=part.indexOf('=');
    return separator<0?[part,'']:[part.slice(0,separator),decodeURIComponent(part.slice(separator+1))];
  }));
}
const server=createServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const address=server.address(),base=`http://127.0.0.1:${address.port}`;
const io=createRealtimeServer(server,{
  origin:base,
  async authenticate(request){return sessions.get((request.cookies??requestCookies(request)).session)?.userId??null;},
  async authorizeCampaign(userId,id){const profile=profiles.find(item=>item.userId===userId);if(id!==campaignId||!profile)throw Object.assign(new Error('Membership required'),{status:403});return {memberId:profile.memberId};},
  async readWorld(userId){return snapshot(profiles.find(profile=>profile.userId===userId));},
  async moveWorld(userId,id,command){
    const profile=profiles.find(item=>item.userId===userId),player=authority.players.find(item=>item.memberId===profile?.memberId);
    if(!player||id!==campaignId)throw Object.assign(new Error('Membership required'),{status:403});
    if(command.sequence!==player.sequence+1)throw Object.assign(new Error('Movement is out of sequence.'),{status:409});
    const offset={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]},[dx,dy]=offset[command.direction]??[0,0],x=player.x+dx,y=player.y+dy;
    if(x<0||y<0||authority.players.some(other=>other!==player&&other.area===player.area&&other.x===x&&other.y===y))throw Object.assign(new Error('Another Pokemon occupies that tile.'),{status:409});
    Object.assign(player,{x,y,sequence:command.sequence});return snapshot(profile);
  },
});
const clients=[];
function connect(profile){const client=createClient(base,{path:'/api/realtime/socket.io',transports:['websocket'],forceNew:true,reconnection:false,auth:{campaignId},extraHeaders:{Cookie:`session=${profile.token}`,Origin:base}});clients.push(client);return client;}
function once(client,event){return new Promise(resolve=>client.once(event,resolve));}
function acknowledgement(client,event,payload){return new Promise(resolve=>{if(payload===undefined)client.emit(event,resolve);else client.emit(event,payload,resolve);});}
try{
  const clientsByProfile=profiles.map(connect);
  await Promise.all(clientsByProfile.map(client=>new Promise((resolve,reject)=>{client.once('connect',resolve);client.once('connect_error',reject);} )));
  const joined=await Promise.all(clientsByProfile.map(client=>acknowledgement(client,'world:join')));
  assert(joined.every(result=>result.ok&&result.data.players.filter(player=>player.own).length===1));
  assert.deepEqual(joined.map(result=>result.data.self.memberId),profiles.map(profile=>profile.memberId));
  const started=performance.now();
  const simultaneous=await Promise.all([
    acknowledgement(clientsByProfile[0],'world:move',{kind:'move',sequence:1,direction:'right'}),
    acknowledgement(clientsByProfile[1],'world:move',{kind:'move',sequence:1,direction:'right'}),
  ]);
  const simultaneousAckMs=performance.now()-started;
  assert(simultaneous.every(result=>result.ok),'simultaneous non-colliding moves should both be committed');
  const collision=await acknowledgement(clientsByProfile[2],'world:move',{kind:'move',sequence:1,direction:'left'});
  assert.equal(collision.ok,false);assert.equal(collision.error.code,'conflict','occupied destinations must be rejected');
  const notices=clientsByProfile.map(client=>{const seen=[];client.on('scope:revision',notice=>seen.push(notice));return seen;});
  io.publishRevisionNotice(campaignId,'battle',8,'encounter-one');
  io.publishRevisionNotice(campaignId,'battle',1,'encounter-two');
  io.publishRevisionNotice(campaignId,'battle',7,'encounter-one');
  await new Promise(resolve=>setTimeout(resolve,20));
  for(const seen of notices)assert.deepEqual(seen.map(notice=>notice.revision),[8,1]);
  clientsByProfile[1].disconnect();
  const rejoined=connect(profiles[1]);
  await new Promise((resolve,reject)=>{rejoined.once('connect',resolve);rejoined.once('connect_error',reject);});
  const resumed=await acknowledgement(rejoined,'world:join');
  assert.equal(resumed.data.self.memberId,'member-player-two');
  assert.equal(resumed.data.visitId,'fixture-visit');
  assert.equal(resumed.data.self.x,3,'reconnect must recover committed position');
  const unauthorized=connect({...profiles[0],token:'unknown-token'});
  const denied=await new Promise(resolve=>{unauthorized.once('connect',()=>resolve({ok:true}));unauthorized.once('connect_error',error=>resolve({ok:false,error}));});
  assert.equal(denied.ok,false,'unauthenticated profile must be rejected');
  console.log(JSON.stringify({result:'PASS',profiles:3,auth:'fixture session adapter',acknowledgedMoves:2,simultaneousAckMs:Number(simultaneousAckMs.toFixed(2)),collision:'rejected',unauthorized:'rejected',reconnect:'authoritative position resync',database:'not used; fixture only'}));
}finally{
  for(const client of clients)client.disconnect();
  await new Promise(resolve=>io.close(resolve));
}
