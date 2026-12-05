import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {io as createClient} from 'socket.io-client';
import {createRealtimeServer} from '../src/server/realtime-core.ts';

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
const server=createServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const address=server.address(),base=`http://127.0.0.1:${address.port}`;
const io=createRealtimeServer(server,{
  origin:base,
  async authenticate(request){return sessions.get(request.cookies?.session)?.userId??null;},
  async authorizeCampaign(userId,id){const profile=profiles.find(item=>item.userId===userId);if(id!==campaignId||!profile)throw Object.assign(new Error('Membership required'),{status:403});return {memberId:profile.memberId};},
  async readWorld(userId){return snapshot(profiles.find(profile=>profile.userId===userId));},
  async moveWorld(){throw new Error('Movement is outside this fixture');},
});
const clients=[];
function connect(profile){const client=createClient(base,{path:'/api/realtime/socket.io',transports:['websocket'],forceNew:true,reconnection:false,auth:{campaignId},extraHeaders:{Cookie:`session=${profile.token}`,Origin:base}});clients.push(client);return client;}
function once(client,event){return new Promise(resolve=>client.once(event,resolve));}
function acknowledgement(client,event){return new Promise(resolve=>client.emit(event,resolve));}
try{
  const clientsByProfile=profiles.map(connect);
  await Promise.all(clientsByProfile.map(client=>new Promise((resolve,reject)=>{client.once('connect',resolve);client.once('connect_error',reject);} )));
  const joined=await Promise.all(clientsByProfile.map(client=>acknowledgement(client,'world:join')));
  assert(joined.every(result=>result.ok&&result.data.players.filter(player=>player.own).length===1));
  assert.deepEqual(joined.map(result=>result.data.self.memberId),profiles.map(profile=>profile.memberId));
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
  console.log('Disposable three-profile session fixture: campaign admission, personalized world scope, per-encounter revision ordering and reconnect resync PASS. Authentication uses injected fixture session tokens; no database or real NextAuth session is involved.');
}finally{
  for(const client of clients)client.disconnect();
  await new Promise(resolve=>io.close(resolve));
}
