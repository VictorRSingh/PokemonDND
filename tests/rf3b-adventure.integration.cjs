const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { sql } = require('drizzle-orm');
const { main } = require('./invitation-dev-login.integration.cjs');

let checks = 0;
async function expect(response, status, label) {
  const result = await response;
  assert.equal(result.status, status, label + (result.data?.error ? ' / ' + result.data.error : ''));
  checks++;
  return result.data;
}

const envelope = (expectedRevision, body) => ({ commandId:randomUUID(), expectedRevision, ...body });
const post = (client, path, body) => client.request(path, 'POST', body);
const button = label => `Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(label)}&&!b.disabled)`;
async function click(client,label) {
  await client.waitFor('!!('+button(label)+')');
  await client.evaluate(button(label)+'.click()');
}
const page = base => base.slice(4)+'/adventure';

async function checkSkillCard(client,label,expected) {
  await client.motion(true);
  for(const [width,height] of [[1440,900],[390,844],[360,800]]){
    await client.viewport(width,height);
    const actual=await client.evaluate(`(()=>{
      const card=Array.from(document.querySelectorAll('.adventure-skill-check')).find(el=>el.getAttribute('aria-label')===${JSON.stringify(label)});
      const scene=card.closest('.adventure-scene');
      const box=card.getBoundingClientRect();
      const outer=scene.getBoundingClientRect();
      const inside=(r,b)=>r.top>=b.top-1&&r.left>=b.left-1&&r.bottom<=b.bottom+1&&r.right<=b.right+1;
      const result=card.querySelector('.adventure-skill-result');
      const labels=[...card.querySelectorAll('dt, dd, header p, h3, .adventure-skill-pending, .adventure-skill-result strong, .adventure-skill-result p')];
      const luminance=rgb=>{
        const channels=rgb.match(/[\\d.]+/g).slice(0,3).map(value=>Number(value)/255)
          .map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
        return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
      };
      const contrast=labels.map(element=>{
        const fg=luminance(getComputedStyle(element).color);
        const bg=luminance(getComputedStyle(element.closest('.adventure-skill-result')??card).backgroundColor);
        return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
      });
      return {
        bounded:inside(box,outer)&&[...card.children,...labels].every(element=>inside(element.getBoundingClientRect(),box))
          &&card.scrollHeight<=card.clientHeight+1&&card.scrollWidth<=card.clientWidth+1,
        pageFits:document.documentElement.scrollWidth<=document.documentElement.clientWidth,
        contrast:Math.min(...contrast),
        facts:Object.fromEntries(Array.from(card.querySelectorAll('dl > div')).map(pair=>[pair.firstChild.textContent,pair.lastChild.textContent])),
        text:card.innerText,
        face:result?.querySelector('svg text')?.textContent,
        motion:result?getComputedStyle(result.querySelector('svg')).animationName:undefined,
      };
    })()`);
    assert(actual.bounded&&actual.pageFits, label+' overflowed at '+width+'px');
    assert(actual.contrast>=4.5, label+' text contrast was '+actual.contrast+' at '+width+'px');
    assert.deepEqual(actual.facts,expected.facts);
    for(const text of expected.text)assert(actual.text.includes(text),label+' missing '+text);
    assert.equal(actual.face,expected.face);
    if(expected.face)assert.equal(actual.motion,'none');
  }
  await client.motion(false);
  await client.viewport(1440,900);
}
const save = (client, base, path, revision, body, status = 200) =>
  expect(post(client, base + path, envelope(revision, body)), status, path);
const see = (client, base) => expect(client.request(base + '/adventure'), 200, 'Read Adventure');
const next = (client, base) => expect(client.request(base + '/adventure/continue'), 200, 'Continue Adventure');
const invite = (host, base, status = 201) => expect(post(host, base + '/invitations', { hours:1, maxUses:3 }), status, 'Issue invitation');
const join = (guest, code) => post(guest, '/api/campaigns/join', { code });
const lifecycle = (client, base, revision, command, status) => save(client, base, '/lifecycle', revision, { command }, status);
const play = (client, base, view, command, status) => save(client, base, '/adventure/commands', view.next.revision, {
  command:{ visitId:view.world.visitId, ...command },
}, status);

async function campaign(client, name, playMode, dmMode) {
  const { campaign } = await expect(post(client, '/api/campaigns', {
    name, playMode, dmMode, ownerIsPlayer:true, settings:{ maxPlayers:playMode === 'solo' ? 1 : 4, allowLateJoin:false },
  }), 201, 'Create campaign');
  assert.equal(campaign.startedAt, null);
  return '/api/campaigns/' + campaign.id;
}

const investigation = {level:1,abilityScores:{str:10,dex:10,con:10,int:16,wis:10,cha:10},proficiencies:['Investigation']};
async function fixFixtureDie(database,runId,trainerId,pass) {
  const { resolveTrainerSkill } = require('../src/engine/core/trainer-skill.ts');
  for(let i=0;i<50;i++){
    const seed=i.toString(16).padStart(64,'0');
    const number=createHash('sha256').update(JSON.stringify([seed,'causeway',trainerId,'survey'])).digest().readUInt32LE(0);
    const roll=resolveTrainerSkill(5,12,number);
    if(roll.success===pass){
      await database.execute(sql`update adventure_runs set seed=${seed} where id=${runId}`);
      return roll.die;
    }
  }
  assert.fail('Could not identify a deterministic test fixture seed');
}

async function solo(database, host, guest) {
  const base = await campaign(host, 'Bellwater solo', 'solo', 'automated');
  const id = base.split('/').at(-1);
  await expect(host.request(base, 'DELETE'), 409, 'Managed campaign retention');
  await expect(guest.request(base + '/adventure'), 404, 'Outsider view denied');
  await expect(guest.request(base + '/adventure/continue'), 404, 'Outsider resolver denied');
  const draft = await next(host, base);
  assert.equal(draft.state, 'draft');
  const counts = () => database.execute(sql`select p.revision,(select count(*) from adventure_events where campaign_id=${id}) as n
    from campaign_progress p where campaign_id=${id}`).then(result => result.rows[0]);
  assert.deepEqual(await counts(), {revision:0,n:'0'});
  assert.deepEqual(await next(host, base), draft);
  assert.deepEqual(await counts(), {revision:0,n:'0'});
  const definitions = base + '/adventure/definitions';
  const publish = envelope(0, { template:'bellwater' });
  const authored = await expect(post(host, definitions, publish), 201, 'Publish sample');
  assert.deepEqual(await expect(post(host, definitions, publish), 201, 'Repeat publish'), authored);
  await expect(post(host, definitions, { ...publish, mode:'open-ended' }), 409, 'Different input cannot reuse command ID');
  await save(host, base, '/adventure/definitions', 0, { template:'bellwater' }, 409);
  const { bellwater } = require('../src/engine/core/adventure.ts');
  await save(host, base, '/adventure/definitions', authored.revision, {
    definition:{ ...bellwater, entry:'missing' },
  }, 400);
  const { chapter, ...withoutChapter } = bellwater;
  const open = await save(host, base, '/adventure/definitions', authored.revision, {
    definition:{ ...withoutChapter, title:'The open marsh', mode:'open-ended' },
  }, 201);
  const catalog = await see(host, base);
  assert.equal(catalog.campaign.startedAt, null);
  assert.equal(catalog.definitions.find(row => row.id === authored.definitionId).chapter, 'Across the marsh');
  assert.equal(catalog.definitions.find(row => row.id === open.definitionId).chapter, null);

  const begin = envelope(open.revision, { command:{ kind:'begin', definitionId:authored.definitionId } });
  const begun = await expect(post(host, base + '/lifecycle', begin), 200, 'Begin Adventure');
  assert.deepEqual(await expect(post(host, base + '/lifecycle', begin), 200, 'Duplicate Begin'), begun);
  let view = await see(host, base);
  const startedAt = view.campaign.startedAt;
  assert(startedAt);
  assert.equal(view.campaign.startState, 'started');
  assert.equal(view.next.state, 'scene');
  assert.equal(view.world.location, 'landing');
  assert.equal(view.world.visitId, begun.visitId);
  assert.deepEqual(view.world.map.nodes.map(node=>node.state).sort(), ['current','reachable','undiscovered']);
  assert(!JSON.stringify(view.world.map).includes('Lantern Tower'));
  await play(host, base, view, { kind:'choose', choiceId:'ask' }, 409);
  const {character} = await expect(post(host, base + '/character', { mode:'new', name:'Solo explorer' }), 201, 'Create solo trainer');
  await play(host, base, view, { kind:'choose', choiceId:'ask' });
  view = await see(host, base);
  await play(host, base, view, { kind:'request', text:'Ask the ferrymaster' }, 409);
  await play(host, base, view, { kind:'travel', connectionId:'north' }, 409);
  const paused = await lifecycle(host, base, view.next.revision, { kind:'pause' });
  assert.equal((await next(host, base)).state, 'paused');
  await play(host, base, await see(host, base), { kind:'travel', connectionId:'east' }, 409);
  await lifecycle(host, base, paused.revision, { kind:'resume' });
  await play(host, base, await see(host, base), { kind:'travel', connectionId:'east' });
  view = await see(host, base);
  assert.equal(view.world.location, 'causeway');
  assert.equal(view.world.actions[0].check.modifier, 0);
  const savedProfile=await lifecycle(host,base,view.next.revision,{kind:'trainer-profile',trainerId:character.id,profile:investigation});
  await expect(post(guest,base+'/lifecycle',envelope(savedProfile.revision,{command:{kind:'trainer-profile',trainerId:character.id,profile:investigation}})),404,'Outsider profile update');
  view=await see(host,base);
  assert.equal(view.world.actions[0].check.modifier,5);
  const natural=await fixFixtureDie(database,view.world.runId,character.id,true);
  const command=envelope(view.next.revision,{command:{kind:'choose',visitId:view.world.visitId,choiceId:'survey'}});
  const rolled=await expect(post(host,base+'/adventure/commands',command),200,'Automated skill roll');
  assert.deepEqual(await expect(post(host,base+'/adventure/commands',command),200,'Exact auto retry'),rolled);
  view=await see(host,base);
  const trained=view.world.requests.find(request=>request.id===rolled.requestId).outcome;
  assert.equal(trained.die,natural);
  assert.equal(trained.total,natural+5);
  assert.equal(trained.success,true);
  assert.equal(view.world.objectives.find(goal=>goal.key==='markers').status,'completed');
  await play(host,base,view,{kind:'choose',choiceId:'survey'},409);
  await play(host, base, view, { kind:'travel', connectionId:'north' });
  view = await see(host, base);
  assert.equal(view.world.location, 'tower');
  await play(host, base, view, { kind:'choose', choiceId:'report' }, 409);
  await play(host, base, view, { kind:'choose', choiceId:'light' });
  view = await see(host, base);
  assert.equal(view.world.objectives.find(goal=>goal.key==='signal').status, 'completed');
  await play(host, base, view, { kind:'choose', choiceId:'light' }, 409);
  await play(host, base, view, { kind:'choose', choiceId:'report' });
  view = await see(host, base);
  assert.equal(view.next.state, 'completed');
  assert.equal(view.world.status, 'completed');
  assert.equal(view.campaign.startedAt, startedAt);
  assert(view.journal.some(row => row.message.includes('lamp glows')));
  assert.equal(view.journal.filter(row=>row.kind==='skill-resolved').length,1);
  assert.equal(view.journal.filter(row=>row.message.includes('The Lamps of Bellwater')).length,1);
  assert.match(view.world.conclusion,/crossing is open/);
  await lifecycle(host, base, view.next.revision, { kind:'begin', definitionId:open.definitionId });
  view = await see(host, base);
  assert.equal(view.world.mode, 'open-ended');
  assert.equal(view.campaign.startedAt, startedAt);
  await play(host, base, view, { kind:'finish' }, 409);
  await play(host,base,view,{kind:'travel',connectionId:'east'});
  view=await see(host,base);
  const missed=await fixFixtureDie(database,view.world.runId,character.id,false);
  const failed=await play(host,base,view,{kind:'choose',choiceId:'survey'});
  view=await see(host,base);
  const failedRoll=view.world.requests.find(request=>request.id===failed.requestId).outcome;
  assert.equal(failedRoll.die,missed);
  assert.equal(failedRoll.success,false);
  assert.match(failedRoll.message,/silt obscures/);
  assert.equal(view.world.objectives.find(goal=>goal.key==='markers').status,'open');
  assert(view.journal.some(row=>row.message.includes('failed Investigation')));
  await play(host,base,view,{kind:'travel',connectionId:'west'});
  await play(host,base,await see(host,base),{kind:'travel',connectionId:'east'});
  const revisit=await see(host,base);
  assert.equal(revisit.world.actions[0].attempt,'accepted');
  await play(host,base,revisit,{kind:'choose',choiceId:'survey'},409);
  await play(host,base,revisit,{kind:'end',reason:'The party returns to the dock.'});
  assert.equal((await see(host,base)).world.status,'ended');
  console.log('Solo: read-only resolver, structured completion, open-ended custom region, revision/retry, and pause/resume passed.');
  return open.definitionId;
}

async function multiplayer(database,host,guest,foreignDefinition,origin,browser) {
  const base = await campaign(host, 'Bellwater party', 'multiplayer', 'human');
  const issued = await invite(host, base);
  await expect(join(guest, issued.code), 200, 'Join before gameplay');
  await save(guest, base, '/adventure/definitions', 0, { template:'bellwater' }, 403);
  const {bellwater}=require('../src/engine/core/adventure.ts');
  const definition={...bellwater,scenes:bellwater.scenes.map(scene=>scene.key==='causeway'?{...scene,choices:[...scene.choices,{
    kind:'skill',key:'fog',label:'Listen through the fog',skill:'Perception',dc:30,hideDC:true,
    outcome:'You can hear the tower bell.',failureOutcome:'Fog muffles the bell.',
  }]}:scene)};
  const published = await save(host, base, '/adventure/definitions', 0, { definition }, 201);
  await lifecycle(guest, base, published.revision, { kind:'begin', definitionId:published.definitionId }, 403);
  await lifecycle(host, base, published.revision, { kind:'begin', definitionId:foreignDefinition }, 404);
  await lifecycle(host, base, published.revision, { kind:'begin', definitionId:published.definitionId });
  await invite(host, base, 409);
  await expect(join(guest, issued.code), 200, 'Existing member can reconnect');
  const invites = await expect(host.request(base + '/invitations'), 200, 'Read invite uses');
  assert.equal(invites.find(row => row.id === issued.invitation.id).useCount, 1);
  for (const [client, name] of [[host, 'Party owner'], [guest, 'Party trainer']]) {
    await expect(post(client, base + '/character', { mode:'new', name }), 201, 'Create campaign trainer');
  }
  let view = await see(guest, base);
  const requestCommand = text => envelope(view.next.revision, { command:{ kind:'request', visitId:view.world.visitId, text } });
  const request = requestCommand('Ask privately for a dry cloak.');
  const ownerRequest = requestCommand('Ask for directions.');
  const [one, two] = await Promise.all([
    post(guest, base + '/adventure/commands', request),
    post(host, base + '/adventure/commands', ownerRequest),
  ]);
  assert.deepEqual([one.status,two.status].sort(), [200,409]);
  const guestWon = one.status === 200;
  const queued = (guestWon ? one : two).data;
  assert.deepEqual(await expect(post(guestWon ? guest : host, base + '/adventure/commands',
    guestWon ? request : ownerRequest), 200, 'Retry concurrent winner'), queued);
  view = await see(host, base);
  assert.equal(view.world.requests.filter(row => row.status === 'pending').length, 1);
  assert(!JSON.stringify(view.journal).includes('dry cloak'));
  const current = { kind:'adjudicate', requestId:queued.requestId, accept:true, reason:'The ferrymaster lends the trainer a spare cloak.' };
  await play(guest, base, view, current, 403);
  await play(host, base, view, { kind:'travel', connectionId:'east' }, 409);
  await play(host, base, view, current);
  view = await see(guest, base);
  const requested = await play(guest, base, view, { kind:'travel', connectionId:'east' });
  assert.equal((await see(guest, base)).world.location, 'landing');
  await play(host, base, await see(host, base), {
    kind:'adjudicate', requestId:requested.requestId, accept:true, reason:'The party agrees to cross.',
  });
  view = await see(guest, base);
  assert.equal(view.world.location, 'causeway');
  const reconnected = await browser(origin);
  try {
    await reconnected.signInAsTestTrainer();
    assert.deepEqual(await see(reconnected, base), view);
  } finally { await reconnected.close(); }
  const withdrawn = await play(guest, base, view, { kind:'request', text:'Wait while I check my bag.' });
  view = await see(guest, base);
  await play(host, base, view, { kind:'withdraw', requestId:withdrawn.requestId }, 404);
  await play(guest, base, view, { kind:'withdraw', requestId:withdrawn.requestId });
  view = await see(guest, base);
  assert.equal(view.world.requests.find(item=>item.id===withdrawn.requestId).status, 'cancelled');
  await guest.navigate(page(base));
  await guest.waitFor("document.querySelector('.adventure-scene h2')?.textContent==='Marks in the silt'");
  await click(guest,'Request check');
  await guest.waitFor("document.body.innerText.includes('Waiting for the GM to resolve this check.')");
  await checkSkillCard(guest,'Survey the markers',{
    facts:{Ability:'Intelligence (+0)',Proficiency:'Untrained +0',Difficulty:'DC 12',Modifier:'+0'},
    text:['Investigation','Waiting for the GM to resolve this check.'],
  });
  view=await see(guest,base);
  const skill={requestId:view.world.requests.find(request=>request.kind==='skill'&&request.status==='pending').id};
  await play(guest,base,view,{kind:'choose',choiceId:'survey'},409);
  view = await see(host, base);
  await host.navigate(page(base));
  await host.waitFor("document.querySelector('.adventure-requests')?.textContent.includes('Survey the markers')");
  const ruling = { kind:'adjudicate', requestId:skill.requestId, accept:true, reason:'Investigation modifier confirmed by the GM.' };
  await play(guest,base,view,{...ruling,face:20},403);
  await play(host,base,view,{...ruling,face:21},400);
  const roll = envelope(view.next.revision, { command:{ visitId:view.world.visitId, ...ruling, face:17 } });
  const resolved = await expect(post(host, base + '/adventure/commands', roll), 200, 'Deterministic skill resolution');
  assert.deepEqual(await expect(post(host, base + '/adventure/commands', roll), 200, 'Skill roll replay'), resolved);
  view = await see(guest, base);
  const outcome = view.world.requests.find(row => row.id === skill.requestId).outcome;
  assert(outcome.die === 17 && outcome.success && outcome.dc === 12 && outcome.modifier === 0 && outcome.mode === 'manual');
  await play(host,base,view,{...ruling,face:20},409);
  await guest.waitFor("document.querySelector('.adventure-skill-result')?.textContent.includes('Physical d20 17')");
  assert.equal(view.world.actions.find(action=>action.key==='fog').dc,undefined);
  const fog=await play(guest,base,view,{kind:'choose',choiceId:'fog'});
  const {character:guestTrainer}=await expect(guest.request(base+'/character'),200,'Read own trainer');
  let gmView=await see(host,base);
  assert.equal(gmView.world.actions.find(action=>action.key==='fog').dc,30);
  const template={...investigation,abilityScores:{...investigation.abilityScores,wis:18},proficiencies:['Perception']};
  await lifecycle(guest,base,gmView.next.revision,{kind:'trainer-profile',trainerId:guestTrainer.id,profile:template},403);
  await lifecycle(host,base,gmView.next.revision,{kind:'trainer-profile',trainerId:guestTrainer.id,profile:template});
  await host.waitFor("document.querySelector('.adventure-requests')?.textContent.includes('Listen through the fog')");
  await click(host,'Resolve');
  await host.evaluate(`(()=>{
    const area=document.querySelector('.adventure-ruling textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(area,'Listen from the party position.');
    area.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await click(host,'Save ruling');
  await guest.waitFor("document.querySelector('.adventure-scene')?.textContent.includes('Fog muffles the bell.')");
  await checkSkillCard(guest,'Listen through the fog',{
    facts:{Ability:'Wisdom (+0)',Proficiency:'Untrained +0',Difficulty:'Hidden',Modifier:'+0'},
    text:['Perception','Failure','Fog muffles the bell.','Total'],
    face:String((await see(guest,base)).world.requests.find(item=>item.id===fog.requestId).outcome.die),
  });
  view=await see(guest,base);
  const fogRoll=view.world.requests.find(request=>request.id===fog.requestId).outcome;
  assert.equal(fogRoll.success,false);
  assert.equal(fogRoll.modifier,0);
  assert.equal(fogRoll.dc,undefined);
  gmView=await see(host,base);
  assert.match(gmView.journal.find(row=>row.message.includes('failed Perception')).message,/vs DC 30/);
  assert(!view.journal.find(row=>row.message.includes('failed Perception')).message.includes('DC 30'));
  const second=await play(host,base,gmView,{kind:'choose',choiceId:'survey'});
  await play(host,base,await see(host,base),{...ruling,requestId:second.requestId,face:20});
  const awarded=await database.execute(sql`select count(*)::int as count from adventure_events
    where campaign_id=${base.split('/').at(-1)} and kind='skill-resolved' and detail->>'objective'='markers'`);
  assert.equal(awarded.rows[0].count,1);
  view=await see(guest,base);
  await play(host, base, view, { kind:'travel', connectionId:'north' });
  const staleVisit = view.world.visitId;
  view = await see(guest, base);
  await play(guest, base, view, { kind:'choose', visitId:staleVisit, choiceId:'survey' }, 409);
  for (const choiceId of ['light', 'report']) {
    const choice = await play(guest, base, await see(guest, base), { kind:'choose', choiceId });
    await play(host, base, await see(host, base), {
      kind:'adjudicate', requestId:choice.requestId, accept:true, reason:'The teacher confirms the selected action.',
    });
  }
  const hostEnd = await see(host, base);
  const guestEnd = await see(guest, base);
  await host.waitFor("document.querySelector('.adventure-summary h2')?.textContent==='Adventure complete'");
  await guest.waitFor("document.querySelector('.adventure-summary')?.textContent.includes('The crossing is open')");
  assert.equal(hostEnd.next.state, 'completed');
  assert.deepEqual(guestEnd.world.objectives, hostEnd.world.objectives);
  assert.deepEqual(guestEnd.journal.map(row=>[row.kind,row.revision]),hostEnd.journal.map(row=>[row.kind,row.revision]));
  await lifecycle(guest, base, hostEnd.next.revision, { kind:'complete' }, 403);
  const completed = await lifecycle(host, base, hostEnd.next.revision, { kind:'complete' });
  await lifecycle(host, base, completed.revision, { kind:'archive' });
  assert.equal((await see(guest, base)).next.state, 'closed');
  console.log('Multiplayer: shared location recovery, private actions, GM rulings, deterministic skill roll, role and stale checks passed.');
}

async function renderedSolo(database,host){
  const base=await campaign(host,'Bellwater rendered solo','solo','automated');
  const {character}=await expect(post(host,base+'/character',{mode:'new',name:'Map explorer'}),201,'Create browser trainer');
  await lifecycle(host,base,0,{kind:'trainer-profile',trainerId:character.id,profile:investigation});
  await save(host,base,'/adventure/definitions',1,{template:'bellwater'},201);
  await host.navigate(page(base));
  await click(host,'Begin Adventure');
  await click(host,'Ask about the lamp');
  await host.waitFor("document.querySelector('.adventure-choice-status')?.textContent.includes('Completed')");
  assert.equal(await host.evaluate('!!('+button('Ask about the lamp')+')'),false);
  await play(host,base,await see(host,base),{kind:'choose',choiceId:'ask'},409);
  await host.waitFor("!!document.querySelector('.region-map-node[data-state=undiscovered]')");
  assert.equal(await host.evaluate("document.querySelectorAll('.region-map-route').length"),2);
  assert.equal(await host.evaluate("document.body.innerText.includes('Lantern Tower')"),false);
  await host.evaluate("document.querySelector('.region-map-node[data-state=reachable]').click()");
  await click(host,'Travel to Glass Causeway');
  await host.waitFor("document.querySelector('.adventure-scene h2')?.textContent==='Marks in the silt'");
  const before=await see(host,base);
  const die=await fixFixtureDie(database,before.world.runId,character.id,true);
  await play(host,base,before,{kind:'choose',choiceId:'survey',face:20},400);
  await click(host,'Roll d20');
  await host.waitFor("document.querySelector('.adventure-skill-result')?.textContent.includes('Success')");
  assert.equal(await host.evaluate("getComputedStyle(document.querySelector('.adventure-skill-die')).animationName"),'tumble');
  await checkSkillCard(host,'Survey the markers',{
    facts:{Ability:'Intelligence (+3)',Proficiency:'Trained +2',Difficulty:'DC 12',Modifier:'+5'},
    text:['Investigation','Success','Total '+(die+5)],face:String(die),
  });
  await host.navigate(page(base));
  await host.waitFor("document.querySelector('.adventure-skill-result')?.textContent.includes('Success')");
  assert.equal(await host.evaluate("!!document.querySelector('.adventure-skill-die.dice-tumble')"),false);
  await play(host,base,await see(host,base),{kind:'travel',connectionId:'west'});
  await host.waitFor("document.querySelector('.adventure-choice-status')?.textContent.includes('Completed')");
  const returned=await see(host,base);
  await play(host,base,returned,{kind:'choose',choiceId:'ask'},409);
  assert.equal(returned.journal.filter(item=>item.message.includes('spare wick')).length,1);
  await play(host,base,returned,{kind:'travel',connectionId:'east'});
  await host.waitFor("document.querySelector('.adventure-skill-result')?.textContent.includes('Success')");
  await host.evaluate("(()=>{const control=document.querySelector('.region-map-details select');control.value='tower';control.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await click(host,'Travel to Lantern Tower');
  await host.waitFor("document.querySelector('.region-map-node[data-state=unreachable]')?.textContent.includes('Reed Landing')");
  await click(host,'Light the signal lamp');
  await host.waitFor("document.querySelector('[aria-label=Objectives]')?.textContent.includes('Restore the signal lampComplete')");
  await click(host,'Signal that the crossing is open');
  await host.waitFor("document.querySelector('.adventure-summary')?.textContent.includes('Adventure complete')");
  const end=await see(host,base);
  assert(end.world.objectives.every(goal=>goal.status==='completed'));
  assert.equal(await host.evaluate("!!document.querySelector('.adventure-summary a[href$=\\\"/history\\\"]')"),true);
  console.log('Authenticated rendered Bellwater: map buttons and select, auto roll, refresh and completion passed.');
}

async function admissions(host, guest) {
  for (const order of ['start-first', 'join-first', 'race']) {
    const base = await campaign(host, 'Admissions ' + order, 'multiplayer', 'human');
    const published = await save(host, base, '/adventure/definitions', 0, { template:'bellwater' }, 201);
    const issued = await invite(host, base);
    const begin = () => lifecycle(host, base, published.revision, { kind:'begin', definitionId:published.definitionId });
    let result;
    if (order === 'start-first') { await begin(); result = await join(guest, issued.code); }
    if (order === 'join-first') { result = await join(guest, issued.code); await begin(); }
    if (order === 'race') [result] = await Promise.all([join(guest, issued.code), begin()]);
    const uses = (await expect(host.request(base + '/invitations'), 200, 'Read invitation ledger'))[0].useCount;
    assert.equal([200,409].includes(result.status), true);
    if (order !== 'race') assert.equal(result.status, order === 'start-first' ? 409 : 200);
    assert.equal(uses, result.status === 200 ? 1 : 0);
    assert.equal((await guest.request(base + '/adventure')).status, result.status === 200 ? 200 : 404);
    await invite(host, base, 409);
  }
  const base = await campaign(host, 'Issue with Start', 'multiplayer', 'human');
  const published = await save(host, base, '/adventure/definitions', 0, { template:'bellwater' }, 201);
  const [issued, begun] = await Promise.all([
    post(host, base + '/invitations', { hours:1, maxUses:1 }),
    lifecycle(host, base, published.revision, { kind:'begin', definitionId:published.definitionId }),
  ]);
  assert.equal(begun.kind, 'adventure-begun');
  assert([201,409].includes(issued.status));
  if (issued.status === 201) await expect(join(guest, issued.data.code), 409, 'Concurrent issue cannot bypass effective start');
  const ledger = await expect(host.request(base + '/invitations'), 200, 'Issue/start ledger');
  assert.equal(ledger.length, issued.status === 201 ? 1 : 0);
  await expect(host.request(base,'PATCH',{settings:{allowLateJoin:true}}),200,'Owner explicitly allows late seats');
  const reopened = await invite(host, base);
  await expect(join(guest, reopened.code),200,'Admission allowed with late-join policy');
  console.log('Admission: issue and redemption serialize with start, and policy changes preserve membership and invitation use counts.');
}

async function gmAndSeatAdmission(host, guest) {
  const base = await campaign(host, 'Delegated GM authority', 'multiplayer', 'assisted');
  const issued = await invite(host, base);
  await expect(join(guest, issued.code), 200, 'Join GM fixture');
  const members = await expect(host.request(base+'/members'), 200, 'Read scoped roster');
  const member = base+'/members/'+members.find(row=>row.userId==='dev-test-trainer-001').id;
  await expect(host.request(member,'PATCH',{isDm:true,isPlayer:false}),200,'Delegate a non-playing GM');
  await invite(guest, base);
  const published = await save(guest, base, '/adventure/definitions', 0, { template:'bellwater' }, 201);
  const begun = await lifecycle(guest, base, published.revision, { kind:'begin', definitionId:published.definitionId });
  const paused = await lifecycle(guest, base, begun.revision, { kind:'pause' });
  await lifecycle(guest, base, paused.revision, { kind:'resume' });
  await expect(host.request(member,'PATCH',{isPlayer:true}),409,'Adding a player seat after start respects policy');
  await expect(host.request(member,'DELETE'),204,'Remove fixture membership');
  await expect(post(host,member,{}),409,'Restore is a new seat when late joining is disabled');
  await expect(host.request(base,'PATCH',{settings:{allowLateJoin:true}}),200,'Enable late joining');
  await expect(post(host,member,{}),200,'Restore admitted with late joining enabled');
  assert.equal((await see(guest, base)).next.capabilities.manager, false);
  console.log('Delegated GM starts and pauses, while player seat promotion and restoration enforce admission.');
}

async function directBattle(database, host, guest) {
  const { campaignPokemon, campaigns } = require('../src/db/schema/campaigns.ts');
  const { eq } = require('drizzle-orm');
  const base = await campaign(host, 'Direct battle start', 'solo', 'automated');
  const id = base.split('/').at(-1);
  const saved = await expect(post(host, base + '/encounters', { kind:'wild' }), 201, 'Create standalone persistent v2 battle');
  assert.equal(saved.state.modelVersion, 2);
  const endpoint = base + '/encounters/' + saved.id;
  let version = saved.version;
  async function act(command, status = 200, faces) {
    const result = await expect(post(host, endpoint, { expectedVersion:version, command, faces }), status, command.action);
    if (status === 200) version = result.version;
    return result;
  }
  await act({ action:'start' }, 403);
  assert.equal((await see(host, base)).campaign.startedAt, null);
  const { character } = await expect(post(host, base + '/character', { mode:'new', name:'Battle trainer' }), 201, 'Create battle trainer');
  const [pokemon] = await database.insert(campaignPokemon).values({
    characterId:character.id, name:'Charmander', number:4,
    data:{ level:1, current_level:null, armor_class:11, hit_points:20, current_hit_points:null, selected_moves:['Scratch'],
      stats:Object.fromEntries(['str','dex','con','int','wis','cha'].map(key => [key,{value:10}])) },
  }).returning({id:campaignPokemon.id});
  await act({ action:'register', side:0, selection:{ kind:'roster', pokemonId:pokemon.id } });
  await act({ action:'register', side:1, selection:{ kind:'species', speciesId:'bulbasaur' } });
  const before = await see(host, base);
  assert.equal(before.campaign.startedAt, null);
  assert.equal(before.next.battles[0].id, saved.id);
  await act({ action:'configure', dice:'hybrid' });
  await act({ action:'start' }, 202);
  assert.equal((await see(host, base)).campaign.startedAt, null);
  const active = await act({ action:'start' }, 200, [20,1]);
  assert.equal(active.status, 'active');
  const after = await see(host, base);
  assert(after.campaign.startedAt);
  assert.equal(after.next.battles[0].id, saved.id);
  assert(after.journal.some(event => event.kind === 'campaign-started'));
  await expect(guest.request(endpoint), 404, 'Outsider battle denied');

  // Emulate an RF.2 row for which no historical campaign start was recorded.
  await database.update(campaigns).set({startedAt:null}).where(eq(campaigns.id,id));
  const legacy = await see(host, base);
  assert.equal(legacy.campaign.startState, 'legacy-started');
  assert.equal(legacy.campaign.startedAt, null);
  await lifecycle(host, base, legacy.next.revision, { kind:'reconcile-legacy-start', disposition:'pre-game', reason:'Fixture' }, 409);
  await lifecycle(host, base, legacy.next.revision, { kind:'reconcile-legacy-start', disposition:'prior-play', reason:'Verified exact launch evidence' });
  const evidence = await database.execute(sql`select detail->'evidence' as evidence from adventure_events
    where campaign_id=${id} and kind='legacy-start-reconciled'`);
  assert.deepEqual(evidence.rows[0].evidence.confirmed, [saved.id]);
  assert.equal((await see(host, base)).campaign.startedAt, null);
  assert.deepEqual((await expect(host.request(endpoint), 200, 'Legacy battle still readable')).state, active.state);
  console.log('Direct launch: failed setup leaves draft, model 2 launch records start, and prior play remains readable with a null historical timestamp.');
}

async function linkedRecovery(database, host) {
  const base = await campaign(host, 'Read-only link fixture', 'solo', 'automated');
  const id = base.split('/').at(-1);
  const published = await save(host, base, '/adventure/definitions', 0, { template:'bellwater' }, 201);
  const begun = await lifecycle(host, base, published.revision, { kind:'begin', definitionId:published.definitionId });
  const saved = await expect(post(host, base + '/encounters', { kind:'wild' }), 201, 'Create unrelated saved battle');
  assert.equal((await next(host, base)).state, 'scene');
  const link = randomUUID();
  // Insert synthetic link records into the disposable fixture to exercise the read contract prior to RF.3F.
  await database.execute(sql`insert into adventure_encounter_links(id,campaign_id,run_id,visit_id,status)
    values (${link},${id},${begun.runId},${begun.visitId},'discovered')`);
  assert.equal((await next(host, base)).state, 'discovered');
  await play(host, base, await see(host, base), { kind:'travel', connectionId:'east' }, 409);
  await database.execute(sql`update adventure_encounter_links set status='linked',encounter_id=${saved.id} where id=${link}`);
  const linked = await next(host, base);
  assert.equal(linked.state, 'preparation');
  assert(linked.target.href.endsWith('?encounter=' + saved.id));
  await expect(host.request(base + '/encounters/' + saved.id, 'PATCH', {
    action:'archive', expectedVersion:saved.version, expectedUpdatedAt:saved.updatedAt,
  }), 200, 'Archive linked setup fixture');
  const recovery = await next(host, base);
  assert.equal(recovery.state, 'recovery');
  assert.equal(recovery.revision, begun.revision);
  console.log('Read-only linked fixtures distinguish discovery, exact preparation and archived recovery.');
}

main(async ({database,host,guest,origin,browser}) => {
  const foreignDefinition = await solo(database, host, guest);
  await multiplayer(database,host,guest,foreignDefinition,origin,browser);
  await renderedSolo(database,host);
  await admissions(host, guest);
  await gmAndSeatAdmission(host, guest);
  await directBattle(database, host, guest);
  await linkedRecovery(database, host);
  console.log(checks + ' authenticated adventure HTTP assertions passed.');
}, 'rf3b').catch(error => { console.error(error); process.exitCode=1; });
