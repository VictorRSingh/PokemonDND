const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { Pool } = require('pg');
const { drizzle } = require('drizzle-orm/node-postgres');
const { eq } = require('drizzle-orm');
const { getServerSession } = require('next-auth/next');

const root = path.resolve(__dirname, '..');
const rollback = Symbol('rollback fixture');
const trainer = 'dev-test-trainer-001';
const chromePath = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function browser(origin) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemondnd-rf11-'));
  const child = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir='+temp, '--disable-background-networking', '--no-first-run', 'about:blank'], {stdio:'ignore', windowsHide:true});
  child.on('error', () => {});
  let socket;
  async function close() {
    socket?.close();
    child.kill();
    if (child.exitCode === null && child.signalCode === null) {
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), sleep(1000)]);
    }
    const relative = path.relative(path.resolve(os.tmpdir()), path.resolve(temp));
    if (relative.startsWith('pokemondnd-rf11-') && path.basename(relative) === relative) {
      fs.rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:100});
    }
  }
  try {
    const flag = path.join(temp, 'DevToolsActivePort');
    for (let i = 0; i < 80 && !fs.existsSync(flag); i++) await sleep(100);
    const port = parseInt(fs.readFileSync(flag, 'utf8'), 10);
    const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
    socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    const pending = new Map();
    let id = 0;
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      pending.get(message.id)?.(message);
      pending.delete(message.id);
    });
    function call(method, params) {
      return new Promise((resolve, reject) => {
        const key = ++id;
        pending.set(key, message => message.error ? reject(Error(message.error.message)) : resolve(message.result));
        socket.send(JSON.stringify({id:key,method,params}));
      });
    }
    async function evaluate(expression) {
      const response = await call('Runtime.evaluate', { expression, awaitPromise:true, returnByValue:true });
      if (response.exceptionDetails) throw Error('Browser fixture evaluation failed');
      return response.result.value;
    }
    await call('Page.navigate', {url:origin});
    for (let i = 0; i < 80 && await evaluate('location.origin') !== origin; i++) await sleep(100);
    assert.equal(await evaluate('location.origin'), origin);
    return {
      close,
      evaluate,
      viewport(width,height) { return call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false}); },
      mouse(type,x,y) {return call('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:type==='mouseMoved'?0:1});},
      motion(reduce) { return call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduce?'reduce':'no-preference'}]}); },
      async navigate(route) { await call('Page.navigate',{url:origin+route}); },
      async waitFor(expression) {
        for(let i=0;i<100;i++) {
          if(await evaluate(expression).catch(()=>false))return;
          await sleep(100);
        }
        throw Error('Browser condition timed out: '+expression+' / '+await evaluate('document.body.innerText.slice(0,650)').catch(()=>''));
      },
      async signInAsTestTrainer() {
        await call('Page.navigate', {url:origin+'/dev-login'});
        const button = 'document.querySelector("form[action=\\\"/api/auth/dev-login\\\"] button")';
        for (let i=0;i<80&&!await evaluate('!!'+button);i++) await sleep(100);
        await evaluate(button+'.click()');
        for (let i=0;i<80&&await evaluate('location.pathname')!=='/campaigns';i++) await sleep(100);
        assert.equal(await evaluate('location.pathname'),'/campaigns');
      },
      cookie: async () => (await call('Network.getCookies', {urls:[origin]})).cookies.find(entry => entry.name === 'next-auth.session-token'),
      async request(url, method='GET', body) {
        return evaluate(`(async () => {
          const response = await fetch(${JSON.stringify(url)}, {
            method:${JSON.stringify(method)},
            ${body === undefined ? '' : `headers:{'Content-Type':'application/json'}, body:${JSON.stringify(JSON.stringify(body))}`}
          });
          return {status:response.status, redirected:response.redirected, data:await response.json().catch(()=>null)};
        })()`);
      },
    };
  } catch (error) { await close(); throw error; }
}

async function main(checkpointC, suite = 'rf2c') {
  const optIn = checkpointC ? `${suite.toUpperCase()}_VERIFY_DISPOSABLE_DB` : 'RF11_VERIFY_LOCAL_DB';
  if (process.env[optIn] !== 'true') {
    throw Error('Explicit disposable database integration opt-in is required.');
  }
  const dbUrl = new URL(process.env.DATABASE_URL);
  if (!['localhost','127.0.0.1','[::1]'].includes(dbUrl.hostname)) throw Error('The integration test requires a loopback PostgreSQL target.');
  if (checkpointC && (dbUrl.protocol !== 'postgresql:' || dbUrl.hostname !== '127.0.0.1' || dbUrl.pathname !== `/${suite}`)) {
    throw Error(`This suite requires a disposable loopback database named ${suite}.`);
  }
  const pool = new Pool({ connectionString: dbUrl.href, connectionTimeoutMillis: 3000 });
  const resolve = Module._resolveFilename;
  const load = Module._load;
  const transpile = filename => ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,compilerOptions:{
    module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX, esModuleInterop:true
  }}).outputText;
  require.extensions['.ts'] = require.extensions['.tsx'] = (module,filename) => module._compile(transpile(filename),filename);
  Module._resolveFilename = function(request,...args) {
    return resolve.call(this, request.startsWith('@/') ? path.join(root,'src',request.slice(2)) : request, ...args);
  };
  try {
    const database = drizzle(pool);
    if (checkpointC) {
      const preflight = await database.execute("select current_database() as name, (select count(*) from campaigns) as campaigns, (select count(*) from sessions) as sessions");
      assert.deepEqual(preflight.rows[0], {name:suite,campaigns:'0',sessions:'0'}, 'Use an empty disposable database seeded only with Test Trainer');
    }
    async function exercise(tx) {
      Module._load = function(request, parent, ...args) {
        if (request === '@/db' || (request === '../db' && parent?.filename === path.join(root,'src/lib/auth.ts'))) return {db:tx};
        return load.call(this, request, parent, ...args);
      };
      const { users } = require('../src/db/schema/auth.ts');
      const { campaignPokemon, campaignInvitations } = require('../src/db/schema/campaigns.ts');
      const owner = 'rf11-fixture-' + randomUUID();
      assert.equal((await tx.select({id:users.id}).from(users).where(eq(users.id,trainer))).length,1,'Existing Test Trainer account must be present');
      assert((await tx.execute("select column_name from information_schema.columns where table_name='campaign_encounters' and column_name in ('lobby','archived_at','archived_by')")).rowCount === 3);
      await tx.insert(users).values({id:owner,name:'RF.1.1 fixture owner'});
      process.env.NODE_ENV = 'development';
      const routes = {
        campaign:require('../src/pages/api/campaigns/index.ts').default,
        story:require('../src/pages/api/campaigns/story.ts').default,
        invite:require('../src/pages/api/campaigns/[id]/invitations/index.ts').default,
        revoke:require('../src/pages/api/campaigns/[id]/invitations/[inviteId].ts').default,
        join:require('../src/pages/api/campaigns/join.ts').default,
        character:require('../src/pages/api/campaigns/[id]/character/index.ts').default,
        encounters:require('../src/pages/api/campaigns/[id]/encounters/index.ts').default,
        encounter:require('../src/pages/api/campaigns/[id]/encounters/[encounterId].ts').default,
        dev:require('../src/pages/api/auth/dev-login.ts').default,
        ...(checkpointC && {history:require('../src/pages/api/campaigns/[id]/history.ts').default}),
        ...(['rf3b','rf4b'].includes(suite)&&{captureBag:require('../src/pages/api/campaigns/[id]/capture-bag.ts').default}),
        ...(suite === 'rf4b' && {progression:require('../src/pages/api/campaigns/[id]/progression.ts').default}),
        ...(['rf3b','rf4b','mp1'].includes(suite) && {leave:require('../src/pages/api/campaigns/[id]/leave.ts').default}),
        ...(['rf3b','rf4b','mp1'].includes(suite) && {
          campaignDetail:require('../src/pages/api/campaigns/[id]/index.ts').default,
          lifecycle:require('../src/pages/api/campaigns/[id]/lifecycle.ts').default,
          members:require('../src/pages/api/campaigns/[id]/members/index.ts').default,
          member:require('../src/pages/api/campaigns/[id]/members/[memberId].ts').default,
          adventure:require('../src/pages/api/campaigns/[id]/adventure/index.ts').default,
          continue:require('../src/pages/api/campaigns/[id]/adventure/continue.ts').default,
          commands:require('../src/pages/api/campaigns/[id]/adventure/commands.ts').default,
          definitions:require('../src/pages/api/campaigns/[id]/adventure/definitions.ts').default,
            lobby:require('../src/pages/api/campaigns/[id]/lobby.ts').default,
          ...(suite==='mp1'&&{worldPresence:require('../src/pages/api/campaigns/[id]/world-presence.ts').default}),
        }),
      };
      const { authOptions } = require('../src/lib/auth.ts');
      const { getServerSideProps, default: DevLogin } = require('../src/pages/dev-login.tsx');
      const { renderToStaticMarkup } = require('react-dom/server');
      const { createElement } = require('react');
      const ownerToken = randomUUID();
      await authOptions.adapter.createSession({sessionToken:ownerToken,userId:owner,expires:new Date(Date.now()+600000)});
      const adventureUi = ['rf3b','rf4b'].includes(suite) ? await require('./adventure-browser-bundle.cjs')(root) : undefined;
        const worldUi=process.env.RF3B_WORLD_BROWSER==='true'?await require('./world-browser-bundle.cjs')(root):undefined;
      const lobbyUi=suite==='mp1'?await require('./lobby-browser-bundle.cjs')(root):undefined;
      const server = http.createServer(async (req,res) => {
        try {
          const url = new URL(req.url, 'http://127.0.0.1');
          const { pathname } = url;
          const parts = pathname.split('/');
          if(lobbyUi&&pathname==='/fixture-lobby.js'){res.setHeader('Content-Type','text/javascript');res.end(lobbyUi.script);return;}
          if(lobbyUi&&(pathname==='/campaigns/multiplayer'||pathname==='/campaigns/multiplayer/create'||pathname==='/campaigns/join'||parts[1]==='campaigns'&&parts[3]==='lobby')){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(lobbyUi.html);return;}
          if(lobbyUi&&worldUi&&parts[1]==='campaigns'&&parts[3]==='world'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(worldUi.html);return;}
          if(worldUi&&pathname==='/fixture-world.js'){res.setHeader('Content-Type','text/javascript');res.end(worldUi.script);return;}
            if(worldUi&&parts[1]==='campaigns'&&parts[3]==='fixture-world'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(worldUi.html);return;}
            if(worldUi&&/^\/data\/(pokemon_master_list|move_list|nature_list)\.json$/.test(pathname)){res.setHeader('Content-Type','application/json');res.end(fs.readFileSync(path.join(root,'public',pathname)));return;}
            if(adventureUi&&pathname==='/fixture-adventure.js'){
            res.setHeader('Content-Type','text/javascript');res.end(adventureUi.script);return;
          }
          if(adventureUi&&parts[1]==='campaigns'&&['adventure','studio'].includes(parts[3])){
            res.setHeader('Content-Type','text/html; charset=utf-8');res.end(adventureUi.html);return;
          }
          req.cookies = Object.fromEntries((req.headers.cookie ?? '').split('; ').filter(Boolean).map(item=>{
            const separator=item.indexOf('=');
            return [item.slice(0,separator),decodeURIComponent(item.slice(separator+1))];
          }));
          req.query = {...Object.fromEntries(url.searchParams),id:parts[3],inviteId:parts[5],encounterId:parts[5],memberId:parts[5]};
          res.status = status => { res.statusCode=status; return res; };
          res.send = body => res.end(body);
          res.json = body => { res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body)); };
          res.redirect = (status,location) => { res.statusCode=status;res.setHeader('Location',location);res.end(); };
          if (pathname === '/fixture-owner') {
            res.setHeader('Set-Cookie',`next-auth.session-token=${ownerToken}; Path=/; HttpOnly; SameSite=Lax`);
            res.status(204).end();return;
          }
          if (pathname === '/fixture-session') {
            res.json(await getServerSession(req,res,authOptions));return;
          }
          if (pathname === '/dev-login') {
            const result=await getServerSideProps({req,res});
            if(result.notFound){res.status(404).end();return;}
            res.setHeader('Content-Type','text/html');
            res.end('<!doctype html>'+renderToStaticMarkup(createElement(DevLogin)));return;
          }
          const selected = pathname === '/api/auth/dev-login' ? routes.dev
            : pathname === '/api/campaigns/story' ? routes.story
            : pathname === '/api/campaigns' ? routes.campaign
            : pathname === '/api/campaigns/join' ? routes.join
            : parts[4] === 'invitations' ? (parts[5] ? routes.revoke : routes.invite)
            : parts[4] === 'history' ? routes.history
            : parts[4] === 'leave' ? routes.leave
            : parts[4] === 'capture-bag' ? routes.captureBag
              : parts[4] === 'progression' ? routes.progression
            : parts[4] === 'lifecycle' ? routes.lifecycle
            : parts[4] === 'members' ? (parts[5] ? routes.member : routes.members)
            : parts[4] === 'lobby' ? routes.lobby
              : parts[4] === 'world-presence' ? routes.worldPresence
              : parts[4] === 'adventure' ? routes[parts[5] ?? 'adventure']
            : parts[4] === 'character' ? routes.character
            : parts[4] === 'encounters' ? (parts[5] ? routes.encounter : routes.encounters)
            : parts[3] && !parts[4] ? routes.campaignDetail : undefined;
          if (!selected) {res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>RF.1.1 fixture</title>');return;}
          const chunks=[];
          for await (const chunk of req) chunks.push(chunk);
          if (chunks.length) req.body=JSON.parse(Buffer.concat(chunks).toString());
          await selected(req,res);
        } catch (error) {
          console.error(error.code ?? error.name);
          res.statusCode=500;res.end();
        }
      });
      await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
      const origin = 'http://127.0.0.1:' + server.address().port;
      process.env.NEXTAUTH_URL = origin;
      process.env.ENABLE_DEV_LOGIN = 'true';
      let host, guest;
      try {
        host = await browser(origin);
        guest = await browser(origin);
        process.env.NODE_ENV = 'production';
        assert.equal((await guest.request('/dev-login')).status,404);
        assert.equal((await guest.request('/api/auth/dev-login','POST',{})).status,404);
        assert.equal(await guest.cookie(),undefined);
        process.env.NODE_ENV = 'development';
        process.env.ENABLE_DEV_LOGIN = 'false';
        assert.equal((await guest.request('/dev-login')).status,404);
        assert.equal((await guest.request('/api/auth/dev-login','POST',{})).status,404);
        process.env.ENABLE_DEV_LOGIN = 'true';
        assert.equal((await guest.request('/dev-login')).status,200);
        assert.equal((await guest.request('/api/auth/dev-login')).status,405);
        assert.equal((await fetch(origin+'/api/auth/dev-login',{method:'POST',headers:{origin:'http://127.0.0.1:1'}})).status,403);
        assert.equal((await host.request('/fixture-owner')).status,204);
        await guest.signInAsTestTrainer();
        const cookie = await guest.cookie();
        assert(cookie.httpOnly && cookie.sameSite === 'Lax' && cookie.path === '/');
        assert.equal((await guest.request('/fixture-session')).data.user.id,trainer);
        assert.equal((await host.request('/fixture-session')).data.user.id,owner);
        console.log('Two independent Chrome profiles read their own database-backed NextAuth sessions. Production, feature flag and foreign origin gates passed.');

        if (checkpointC) {
          await checkpointC({host,guest,database:tx,origin,browser});
          return;
        }

        const created=await host.request('/api/campaigns','POST',{name:'RF.1.1 rollback fixture',playMode:'multiplayer',dmMode:'human',ownerIsPlayer:true,settings:{maxPlayers:4}});
        assert.equal(created.status,201);
        const campaignId=created.data.campaign.id;
        const base='/api/campaigns/'+campaignId;
        const issue=()=>host.request(base+'/invitations','POST',{hours:1,maxUses:1});
        const expired=await issue();
        assert.equal(expired.status,201);
        await tx.update(campaignInvitations).set({expiresAt:new Date(0)}).where(eq(campaignInvitations.id,expired.data.invitation.id));
        const redeem=code=>guest.request('/api/campaigns/join','POST',{code});
        assert.equal((await redeem(expired.data.code)).status,410);
        const revoked=await issue();
        assert.equal((await host.request(base+'/invitations/'+revoked.data.invitation.id,'DELETE')).status,204);
        assert.equal((await redeem(revoked.data.code)).status,410);
        const live=await issue();
        assert.equal((await redeem(live.data.code)).data.campaignId,campaignId);
        const list=await host.request(base+'/invitations');
        assert.equal(list.data.find(row=>row.id===live.data.invitation.id).useCount,1);
        assert.equal((await guest.request(base+'/invitations','POST',{hours:1,maxUses:1})).status,403);
        console.log('Real invitation APIs verified issue, listing, redemption, use count, expiration, revocation and ordinary player denial.');

        async function createRoster(client,name){
          const row=await client.request(base+'/character','POST',{mode:'new',name});
          assert.equal(row.status,201);
          const [pokemon]=await tx.insert(campaignPokemon).values({characterId:row.data.character.id,name:'Charmander',number:4,data:{
            level:1,current_level:null,armor_class:13,hit_points:20,current_hit_points:null,selected_moves:['Scratch'],
            stats:Object.fromEntries(['str','dex','con','int','wis','cha'].map(key=>[key,{value:10}]))
          }}).returning({id:campaignPokemon.id});
          return pokemon.id;
        }
        const hostRoster=await createRoster(host,'Owner trainer');
        const guestRoster=await createRoster(guest,'Test Trainer');
        const encounter=await host.request(base+'/encounters','POST',{kind:'wild'});
        assert.equal(encounter.status,201);
        assert.equal(encounter.data.state.modelVersion,2);
        const endpoint=base+'/encounters/'+encounter.data.id;
        let snapshot=(await guest.request(endpoint)).data;
        const register=(client,pokemonId)=>client.request(endpoint,'POST',{expectedVersion:snapshot.version,command:{action:'register',side:0,selection:{kind:'roster',pokemonId}}});
        assert.equal((await register(guest,hostRoster)).status,403);
        for (const [client,id] of [[host,hostRoster],[guest,guestRoster]]){
          const saved=await register(client,id);
          assert.equal(saved.status,200);
          snapshot=saved.data;
        }
        assert.notEqual(snapshot.lobby.owners[hostRoster],snapshot.lobby.owners[guestRoster]);
        assert.equal((await guest.request(endpoint)).data.state.combatants.filter(actor=>actor.kind==='pokemon').length,2);
        console.log('Both authenticated browser profiles registered their own campaign Pokémon in one persisted encounter. Cross-owner registration was denied.');
      } finally {
        await Promise.allSettled([host?.close(),guest?.close()]);
        await new Promise(resolve=>server.close(resolve));
      }
      throw rollback;
    }
    if (checkpointC) await exercise(database);
    else await database.transaction(exercise);
  } catch (error) {
    if (error !== rollback) throw error;
    console.log('Fixture transaction rolled back.');
  } finally {
    Module._load = load;
    Module._resolveFilename = resolve;
    await pool.end();
  }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode=1; });
module.exports = { main };
