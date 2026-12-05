const assert=require('node:assert/strict');
const { randomUUID }=require('node:crypto');
const { sql }=require('drizzle-orm');
const { main }=require('./invitation-dev-login.integration.cjs');

let checks=0;
const post=(client,path,body)=>client.request(path,'POST',body);
async function expect(request,status,label){
  const response=await request;
  assert.equal(response.status,status,label+' / '+(response.data?.error??''));
  checks++;
  return response.data;
}
const read=(client,base)=>expect(client.request(base+'/adventure'),200,'Adventure read');
const next=(client,base)=>expect(client.request(base+'/adventure/continue'),200,'Continue read');
const send=(client,base,path,revision,body,status=200)=>expect(post(client,base+path,{commandId:randomUUID(),expectedRevision:revision,...body}),status,path);
const action=(client,base,current,command,status=200)=>send(client,base,'/adventure/commands',current.next.revision,{
  command:{visitId:current.world.visitId,...command},
},status);

async function create(client,name,playMode='solo',dmMode='automated',settings={}){
  const {campaign}=await expect(post(client,'/api/campaigns',{name,playMode,dmMode,ownerIsPlayer:true,settings}),201,'Campaign creation');
  return '/api/campaigns/'+campaign.id;
}
async function begin(client,base,definition){
  const published=await send(client,base,'/adventure/definitions',0,definition,201);
  await send(client,base,'/lifecycle',published.revision,{command:{kind:'begin',definitionId:published.definitionId}});
  return read(client,base);
}
function authored(key,trigger,pool=['bulbasaur','squirtle']){
  return {kind:'encounter',key,trigger,label:key,template:{title:key,pool,count:2,map:'trail'},...(trigger==='random'&&{chancePercent:100})};
}
async function linked(host,base,linkId,current){
  const {encounterId}=await action(host,base,current,{kind:'prepare-encounter',linkId});
  return {encounterId,path:base+'/encounters/'+encounterId};
}
async function closeSetup(host,base,linkId,battle){
  const saved=await expect(host.request(battle.path),200,'Read saved battle');
  const ended=await expect(host.request(battle.path,'PATCH',{action:'terminate',expectedVersion:saved.version}),200,'Cancel preparation');
  const settled=await action(host,base,await read(host,base),{kind:'settle-encounter',linkId,encounterVersion:ended.version});
  assert.equal(settled.outcome,'cancelled');
}

async function generation({database,host,guest}){
  const {bellwater}=require('../src/engine/core/adventure.ts');
  const {gameData}=require('../src/services/game-data.ts');
  const {createV2Encounter}=require('../src/engine/core/v2/snapshot.ts');
  const {legalPlacement}=require('../src/engine/core/v2/placement.ts');
  const {generateAdventureBattle,encounterTemplateInput}=require('../src/engine/core/adventure-encounter.ts');
  const base=await create(host,'RF.3C generation','solo','automated',{difficulty:'hard'});
  const copy=choices=>({...bellwater,scenes:bellwater.scenes.map((scene,index)=>({...scene,choices:[...scene.choices,choices[index]]}))});
  await send(host,base,'/adventure/definitions',0,{definition:copy([authored('story','story',['missing-species']),authored('random','random'),authored('wild','wild')])},400);
  await send(host,base,'/adventure/definitions',0,{definition:copy([authored('story','story',[]),authored('random','random'),authored('wild','wild')])},400);
  await send(host,base,'/adventure/definitions',0,{definition:copy([authored('story','story',['weedle']),authored('random','random'),authored('wild','wild')])},400);
  const badAftermath=authored('story','story');
  badAftermath.template.aftermath={victory:'   ',retreat:'Unsupported outcome'};
  await send(host,base,'/adventure/definitions',0,{definition:copy([badAftermath,authored('random','random'),authored('wild','wild')])},400);
  const definition=copy([authored('story','story'),authored('random','random'),authored('wild','wild')]);
  let current=await begin(host,base,{definition});
  assert.equal(current.next.state,'scene');
  await next(host,base);
  assert.equal((await database.execute('select count(*) from adventure_encounter_links')).rows[0].count,'0');
  await action(guest,base,current,{kind:'discover-encounter',choiceId:'story'},404);
  await action(host,base,current,{kind:'discover-encounter',choiceId:'wild'},404);
  const command={kind:'discover-encounter',visitId:current.world.visitId,choiceId:'story'};
  const envelope={commandId:randomUUID(),expectedRevision:current.next.revision,command};
  const discoveries=await Promise.all([post(host,base+'/adventure/commands',envelope),
    post(host,base+'/adventure/commands',{...envelope,commandId:randomUUID()})]);
  assert.deepEqual(discoveries.map(row=>row.status).sort(),[200,409]);
  const winner=discoveries.findIndex(row=>row.status===200);
  const {linkId}=discoveries[winner].data;
  if(winner===0)assert.deepEqual(await expect(post(host,base+'/adventure/commands',envelope),200,'Discovery retry'),discoveries[0].data);
  assert.equal((await next(host,base)).state,'discovered');
  assert.equal((await database.execute('select count(*) from campaign_encounters')).rows[0].count,'0');
  current=await read(host,base);
  const prepare=()=>post(host,base+'/adventure/commands',{commandId:randomUUID(),expectedRevision:current.next.revision,
    command:{kind:'prepare-encounter',linkId,visitId:current.world.visitId}});
  const preparations=await Promise.all([prepare(),prepare()]);
  assert.deepEqual(preparations.map(row=>row.status).sort(),[200,409]);
  const {encounterId}=preparations.find(row=>row.status===200).data;
  const path=base+'/encounters/'+encounterId;
  const saved=await expect(host.request(path),200,'Read generated model 2 setup');
  assert.equal(saved.state.modelVersion,2);
  assert.equal(saved.state.difficultyOverride,'campaign');
  assert.equal(saved.adventure.id,linkId);
  assert.equal(saved.state.combatants.length,2);
  assert(saved.state.combatants.every(actor=>actor.kind==='pokemon'&&actor.sideId==='side-1'&&legalPlacement(saved.state,actor.position,actor.id)));
  assert(Object.values(saved.state.battlefieldTerrain).includes('difficult'));
  assert.equal((await database.execute('select count(*) from campaign_encounters')).rows[0].count,'1');
  const seed=809;
  const template=encounterTemplateInput.parse({...definition.scenes[0].choices.at(-1).template,difficulty:'easy'});
  const setup=()=>generateAdventureBattle(createV2Encounter('c','e','wild',seed),template,gameData(),seed,true);
  assert.deepEqual(setup(),setup());
  assert.equal(setup().difficultyOverride,'easy');
  await closeSetup(host,base,linkId,{path});
  current=await read(host,base);
  assert.equal(current.world.narrative,bellwater.scenes[0].narrative);
  assert.equal(current.world.lastEncounter.message,'The party cancelled the preparation.');
  await action(host,base,current,{kind:'discover-encounter',choiceId:'story'},409);
  const random=await action(host,base,current,{kind:'travel',connectionId:'east'});
  assert(random.linkId);
  await action(host,base,await read(host,base),{kind:'decline-encounter',linkId:random.linkId});
  await action(host,base,await read(host,base),{kind:'travel',connectionId:'west'});
  const second=await action(host,base,await read(host,base),{kind:'travel',connectionId:'east'});
  assert(!second.linkId);
  await action(host,base,await read(host,base),{kind:'travel',connectionId:'north'});
  current=await read(host,base);
  const wild=await action(host,base,current,{kind:'discover-encounter',choiceId:'wild'});
  await closeSetup(host,base,wild.linkId,await linked(host,base,wild.linkId,await read(host,base)));
  const standalone=await expect(post(host,base+'/encounters',{kind:'wild'}),201,'Standalone creation');
  assert.equal(standalone.state.modelVersion,2);
  assert.equal(standalone.state.combatants.length,0);

  const gm=await create(host,'RF.3C GM generation','multiplayer','human',{allowPlayerEncounterCreation:false});
  const invite=await expect(post(host,gm+'/invitations',{hours:1,maxUses:1}),201,'Owner invitation');
  await expect(post(guest,'/api/campaigns/join',{code:invite.code}),200,'Invite redemption');
  await send(guest,gm,'/adventure/definitions',0,{definition:bellwater},403);
  const wildStart={...bellwater,scenes:bellwater.scenes.map((scene,index)=>index?scene:{...scene,choices:[...scene.choices,authored('wild','wild')]})};
  current=await begin(host,gm,{definition:wildStart});
  await action(guest,gm,current,{kind:'discover-encounter',choiceId:'wild'},403);
  await action(guest,gm,current,{kind:'gm-encounter',template},403);
  const custom=await action(host,gm,current,{kind:'gm-encounter',template});
  const prepared=await linked(guest,gm,custom.linkId,await read(guest,gm));
  const view=await expect(host.request(prepared.path),200,'Shared GM encounter');
  assert.equal(view.state.difficultyOverride,'easy');
  assert(view.lobby);
  console.log('Checkpoint C1 generation passed / authored, random, wild and GM generation, deterministic model 2 setup, retries, roles and standalone creation.');
}



const adventurePage=base=>base.slice(4)+'/adventure';
const button=label=>`Array.from(document.querySelectorAll('button')).find(item=>item.textContent.trim()===${JSON.stringify(label)}&&!item.disabled)`;
async function click(client,label){
  await client.waitFor('!!('+button(label)+')');
  await client.evaluate(button(label)+'.click()');
}
const registration=(pokemonId,reserve=false)=>({action:'register',side:0,selection:{kind:'roster',pokemonId},reserve});
async function roster(database,client,base,name){
  const {campaignPokemon}=require('../src/db/schema/campaigns.ts');
  const {character}=await expect(post(client,base+'/character',{mode:'new',name}),201,'Campaign trainer');
  const data={level:20,current_level:null,armor_class:25,hit_points:200,current_hit_points:null,selected_moves:['Scratch'],
    stats:Object.fromEntries(['str','dex','con','int','wis','cha'].map(key=>[key,{value:30}]))};
  const rows=await database.insert(campaignPokemon).values([
    {characterId:character.id,name:'Charmander',number:4,data},
    {characterId:character.id,name:'Charmander',number:4,data},
  ]).returning();
  return rows;
}
async function integrated({database,host,guest,origin,browser},multi){
  const mode=multi?'multiplayer':'solo';
  const base=await create(host,'RF.3C '+mode,mode,multi?'human':'automated',{allowLateJoin:false});
  if(multi){
    const invite=await expect(post(host,base+'/invitations',{hours:1,maxUses:1}),201,'Party invite');
    await expect(post(guest,'/api/campaigns/join',{code:invite.code}),200,'Party admission');
  }
  const owned=await roster(database,host,base,'First trainer');
  const second=multi?await roster(database,guest,base,'Second trainer'):[];
  let definition;
  if(!multi){
    const {bellwaterTower}=require('../src/engine/core/adventure.ts');
    definition=structuredClone(bellwaterTower);
    definition.objectives.push({key:'clue-found',title:'Find the clue',required:false,dependsOn:[]},
      {key:'gate-open',title:'Open the old gate',required:false,dependsOn:['clue-found']});
    const landing=definition.scenes.find(scene=>scene.key==='landing');
    landing.choices[0].objective='clue-found';
    landing.choices[0].dialogue=[{speaker:'Ferrymaster',text:'The key is hidden by the landing.'}];
    landing.choices.push({kind:'choice',key:'open-gate',label:'Open the old gate',outcome:'The gate swings open.',objective:'gate-open',
      requires:['clue-found'],dialogue:[{speaker:'Ferrymaster',text:'The key turns in the old lock.'}]});
  }
  let current=await begin(host,base,definition?{definition}:{template:'bellwater-tower'});
  if(!multi){
    assert(!current.world.actions.some(item=>item.key==='open-gate'),'locked action is hidden from players');
    await action(host,base,current,{kind:'choose',choiceId:'open-gate'},409);
    await action(host,base,current,{kind:'choose',choiceId:'ask'});
    current=await read(host,base);
    assert.equal(current.world.objectives.find(item=>item.key==='clue-found').status,'completed');
    const gated=current.world.actions.find(item=>item.key==='open-gate');
    assert(gated);assert.equal(gated.dialogue[0].speaker,'Ferrymaster');
    await action(host,base,current,{kind:'choose',choiceId:'open-gate'});
    current=await read(host,base);
    assert.equal(current.world.objectives.find(item=>item.key==='gate-open').status,'completed');
  }
  if(multi)await expect(post(host,base+'/invitations',{hours:1,maxUses:1}),409,'Late invite denied');
  if(multi)await action(host,base,current,{kind:'choose',choiceId:'ask'});
  await action(host,base,await read(host,base),{kind:'travel',connectionId:'east'});
  current=await read(host,base);
  const skill=await action(multi?guest:host,base,current,{kind:'choose',choiceId:'survey'});
  if(multi)await action(host,base,await read(host,base),{kind:'adjudicate',requestId:skill.requestId,accept:true,reason:'Fixture check',face:18});
  await action(host,base,await read(host,base),{kind:'travel',connectionId:'north'});
  current=await read(host,base);
  assert.equal(current.world.location,'tower');
  const visitId=current.world.visitId;
  const originalNarrative=current.world.narrative;
  await host.navigate(adventurePage(base));
  const viewport=multi?390:1440;
  await host.viewport(viewport,multi?844:900);
  await click(host,'Investigate the tower entrance');
  await host.waitFor("document.querySelector('.adventure-lead')?.textContent.includes('discovered an encounter')");
  const discovered=await next(host,base);
  const linkId=discovered.encounter.id;
  assert.equal(discovered.state,'discovered');
  if(multi){
    assert.equal((await next(guest,base)).encounter.id,linkId);
    await guest.navigate(adventurePage(base));
    await guest.waitFor("document.body.innerText.includes('Prepare encounter')");
  }
  await click(host,'Prepare encounter');
  await host.waitFor("!!Array.from(document.links).find(item=>item.textContent==='Open preparation')");
  assert.equal(await host.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),true);
  const setup=await next(host,base);
  const id=setup.encounter.encounterId;
  assert.equal(setup.state,'preparation');
  assert(setup.target.href.endsWith('?encounter='+id));
  const endpoint=base+'/encounters/'+id;
  let saved=await expect(host.request(endpoint),200,'Open generated setup');
  const battleCommand=(client,command,override=false)=>post(client,endpoint,{expectedVersion:saved.version,command,override});
  async function combat(client,command,override=false){
    saved=await expect(battleCommand(client,command,override),200,command.action);
    return saved;
  }
  assert(saved.state.combatants.length===1&&saved.state.combatants[0].kind==='pokemon');
  if(multi)await expect(battleCommand(guest,registration(owned[0].id)),403,'Cross-owner setup denied');
  else await expect(battleCommand(guest,registration(owned[0].id)),404,'Nonmember setup denied');
  await combat(host,registration(owned[0].id));
  await combat(host,registration(owned[1].id,true));
  if(multi){
    await combat(guest,registration(second[0].id));
    assert.equal((await next(guest,base)).state,'readiness');
    await combat(host,{action:'ready',ready:true});
    await expect(battleCommand(host,{action:'start'}),403,'Unready launch denied');
    await combat(guest,{action:'ready',ready:true});
    await expect(battleCommand(guest,{action:'start'}),403,'Player launch denied');
  }
  await combat(host,{action:'start'});
  assert(saved.state.combatants.every(actor=>actor.kind==='pokemon'));
  assert.equal((await next(multi?guest:host,base)).state,'battle');
  if(multi){
    const fresh=await browser(origin);
    try{
      await fresh.signInAsTestTrainer();
      assert.equal((await next(fresh,base)).encounter.encounterId,id);
      assert.deepEqual((await expect(fresh.request(endpoint),200,'Reconnect saved battle')).state,saved.state);
    }finally{await fresh.close();}
  }
  current=await read(host,base);
  await send(host,base,'/lifecycle',current.next.revision,{command:{kind:'pause'}});
  assert.equal((await next(multi?guest:host,base)).state,'paused');
  const activeId=()=>saved.state.initiative[saved.state.turn?.slotIndex]?.id;
  await expect(battleCommand(host,{action:'end-turn',actorId:activeId()}),409,'Paused combat write denied');
  await send(host,base,'/lifecycle',(await next(host,base)).revision,{command:{kind:'resume'}});
  assert.equal((await next(host,base)).target.href.endsWith(id),true);
  const foe=saved.state.combatants.find(actor=>actor.sideId==='side-1').id;
  for(let turn=0;saved.status==='active'&&turn<30;turn++){
    const actorId=activeId();
    if(actorId===foe){await combat(host,multi?{action:'end-turn',actorId}:{action:'ai',actorId},multi);continue;}
    const client=multi&&actorId===second[0].id?guest:host;
    if(multi&&turn<3)await expect(battleCommand(client===host?guest:host,{action:'attack',actorId,targetId:foe,moveId:'scratch'}),403,'Cross-owner combat denied');
    await combat(client,{action:'attack',actorId,targetId:foe,moveId:'scratch'});
    if(saved.status==='active'&&activeId()===actorId)await combat(client,{action:'end-turn',actorId});
  }
  assert.deepEqual(saved.state.result,{kind:'victory',winner:'side-0'});
  current=await read(host,base);
  assert.equal(current.next.state,'results');
  assert.equal(current.world.visitId,visitId);
  assert.equal(current.world.objectives.find(item=>item.key==='passage').status,'open');
  assert.equal(current.world.narrative,originalNarrative,'Combat alone does not advance the scene');
  const archive=await expect(host.request(base+'/history?entry='+id),200,'Saved battle results');
  assert.equal(archive.adventure.id,linkId);
  assert.equal(archive.entry.summary.result.winner,'side-0');
  await action(host,base,current,{kind:'settle-encounter',linkId,encounterVersion:saved.version-1},409);
  const finish={commandId:randomUUID(),expectedRevision:current.next.revision,command:{
    kind:'settle-encounter',visitId,linkId,encounterVersion:saved.version,
  }};
  const settled=await Promise.all([post(host,base+'/adventure/commands',finish),
    post(multi?guest:host,base+'/adventure/commands',{...finish,commandId:randomUUID()})]);
  assert.deepEqual(settled.map(row=>row.status).sort(),[200,409]);
  current=await read(host,base);
  assert.equal(current.next.state,'scene');
  assert.equal(current.world.visitId,visitId);
  assert.equal(current.world.objectives.find(item=>item.key==='passage').status,'completed');
  assert.equal(current.journal.filter(item=>item.kind==='encounter-settled').length,1);
  assert.match(current.world.narrative,/wild Pokémon has retreated/);
  const refreshClient=multi?guest:host;
  await refreshClient.navigate(adventurePage(base));
  await refreshClient.waitFor("document.querySelector('.adventure-narrative')?.textContent.includes('has retreated')");
  assert.equal(await refreshClient.evaluate("document.querySelector('.adventure-narrative').textContent"),current.world.narrative);
  await action(host,base,current,{kind:'settle-encounter',linkId,encounterVersion:saved.version},409);
  await action(host,base,current,{kind:'choose',choiceId:'light'});
  await action(host,base,await read(host,base),{kind:'choose',choiceId:'report'});
  await host.waitFor("document.querySelector('.adventure-summary')?.textContent.includes('Adventure complete')");
  const end=await read(multi?guest:host,base);
  assert.equal(end.next.state,'completed');
  assert.deepEqual((await database.execute(sql`select id,name,data from campaign_pokemon where id=${owned[0].id}`)).rows[0].data,owned[0].data);
  console.log('Checkpoint C2 '+mode+' passed / rendered discovery, preparation, battle, results, exact return and completion.');
}

async function terminalOutcomes({database,host}){
  const {bellwater}=require('../src/engine/core/adventure.ts');
  const {readV2Snapshot}=require('../src/engine/core/v2/snapshot.ts');
  const {campaignEncounters}=require('../src/db/schema/campaigns.ts');
  const {eq}=require('drizzle-orm');
  const aftermath={
    defeat:'The party retreats from the marsh gate.',
    draw:'Both sides retreat from the marsh gate.',
    terminated:'The fight at the marsh gate ended early.',
  };
  for(const [outcome,narrative] of Object.entries(aftermath)){
    const base=await create(host,'RF.3C closeout '+outcome,'multiplayer','human');
    const [ally]=await roster(database,host,base,'Closeout trainer');
    const gate=authored('gate','story',[outcome==='draw'?'stunky':'bulbasaur']);
    gate.template.count=1;
    gate.template.aftermath=aftermath;
    gate.template.victory={message:'Gate cleared',objective:'gate-cleared'};
    const definition={...bellwater,objectives:[...bellwater.objectives,{key:'gate-cleared',title:'Clear the gate',required:false}],
      scenes:bellwater.scenes.map(scene=>scene.key===bellwater.entry?{...scene,choices:[...scene.choices,gate]}:scene)};
    const first=await begin(host,base,{definition});
    const {linkId}=await action(host,base,first,{kind:'discover-encounter',choiceId:'gate'});
    const {encounterId,path}=await linked(host,base,linkId,await read(host,base));
    let saved=await expect(host.request(path),200,'Reload preparation');
    const combat=async (command,options={})=>{
      saved=await expect(post(host,path,{expectedVersion:saved.version,command,...options}),200,command.action);
    };
    await combat(registration(ally.id));
    await combat({action:'ready',ready:true});
    await combat({action:'configure',dice:'physical'});
    const foe=saved.state.combatants.find(actor=>actor.sideId==='side-1');
    const faces=saved.state.combatants.map(actor=>actor.id).sort().map(id=>
      (id===ally.id)===(outcome==='draw')?20:1);
    if(outcome==='draw'){
      // Seed only HP and the legal retaliation ability in the disposable setup. Combat still runs through the authenticated API.
      const [stored]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,encounterId));
      const withLowHP=readV2Snapshot({...stored.state,combatants:stored.state.combatants.map(actor=>({...actor,currentHP:1,
        ...(actor.id===foe.id&&{pokemon:{...actor.pokemon,abilityId:'aftermath'}})}))});
      await database.update(campaignEncounters).set({state:withLowHP}).where(eq(campaignEncounters.id,encounterId));
    }
    await combat({action:'start'},{faces});
    const inCombat=await read(host,base);
    assert.equal(inCombat.next.state,'battle');
    assert.equal(inCombat.world.narrative,first.world.narrative);
    assert.equal(inCombat.next.encounter.encounterId,encounterId);
    const actorId=saved.state.initiative[saved.state.turn.slotIndex].id;
    if(outcome==='defeat'){
      assert.equal(actorId,foe.id);
      await combat({action:'ruling',actorId,targetId:ally.id,moveId:'struggle',amount:999,reason:'Fixture defeat'});
      assert.deepEqual(saved.state.result,{kind:'victory',winner:'side-1'});
    }else if(outcome==='draw'){
      assert.equal(actorId,ally.id);
      const command={action:'attack',actorId,targetId:foe.id,moveId:'scratch'};
      const faces=[19];
      let response=await post(host,path,{expectedVersion:saved.version,command,faces});
      for(let i=0;response.status===202&&i<10;i++){
        faces.push(response.data.pendingDice.max);
        response=await post(host,path,{expectedVersion:saved.version,command,faces});
      }
      saved=await expect(Promise.resolve(response),200,'Resolve simultaneous fainting');
      assert.deepEqual(saved.state.result,{kind:'draw',winner:null});
    }else{
      saved=await expect(host.request(path,'PATCH',{action:'terminate',expectedVersion:saved.version}),200,'Live termination');
      assert.deepEqual(saved.state.result,{kind:'terminated',winner:null});
      assert(saved.state.initiative.length>0);
    }
    const results=await read(host,base);
    assert.equal(results.next.state,'results');
    assert.equal(results.world.visitId,first.world.visitId);
    assert.equal(results.world.narrative,first.world.narrative);
    const archive=await expect(host.request(base+'/history?entry='+encounterId),200,'Read terminal encounter history');
    assert.deepEqual(archive.entry.summary.result,saved.state.result);
    const command={kind:'settle-encounter',visitId:first.world.visitId,linkId,encounterVersion:saved.version};
    const receipt={commandId:randomUUID(),expectedRevision:results.next.revision,command};
    const settled=await expect(post(host,base+'/adventure/commands',receipt),200,'Apply terminal outcome');
    assert.equal(settled.outcome,outcome);
    assert.deepEqual(await expect(post(host,base+'/adventure/commands',receipt),200,'Replay terminal receipt'),settled);
    const after=await read(host,base);
    assert.equal(after.next.revision,settled.revision);
    await action(host,base,after,{kind:'settle-encounter',linkId,encounterVersion:saved.version},409);
    assert.equal((await next(host,base)).revision,settled.revision);
    assert.equal(after.next.state,'scene');
    assert.equal(after.world.narrative,narrative);
    assert.equal(after.world.objectives.find(item=>item.key==='gate-cleared').status,'open');
    assert.equal(after.journal.filter(item=>item.kind==='encounter-settled').length,1);
    await action(host,base,after,{kind:'travel',connectionId:'east'});
    const away=await read(host,base);
    assert.notEqual(away.world.narrative,narrative);
    await action(host,base,away,{kind:'travel',connectionId:'west'});
    const returned=await read(host,base);
    assert.notEqual(returned.world.visitId,first.world.visitId);
    assert.equal(returned.world.narrative,narrative);
    assert(!returned.world.encounterChoices.some(choice=>choice.key==='gate'));
  }
  console.log('Checkpoint C closeout defeat, simultaneous-faint draw, live termination, refresh, revisit, and exactly-once outcome application passed.');
}

main(async context=>{
  await generation(context);
  await integrated(context,false);
  await integrated(context,true);
  await terminalOutcomes(context);
  console.log(checks+' authenticated Checkpoint C HTTP assertions passed.');
},'rf3b').catch(error=>{console.error(error);process.exitCode=1;});
