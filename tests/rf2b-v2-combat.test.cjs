const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'), {
  fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,file);

const {createV2Encounter,decodeCombatSnapshot,readV2Snapshot,sharedRules}=require('../src/engine/core/v2/snapshot.ts');
const {applyV2Combat,transitionV2Encounter}=require('../src/engine/core/v2/combat.ts');
const {authorizeV2}=require('../src/engine/core/v2/access.ts');
const {publicV2Encounter,v2Readiness}=require('../src/engine/core/v2/views.ts');
const {applyCombat}=require('../src/engine/core/persistent-combat.ts');
const {createRulesetSnapshot}=require('../src/engine/core/rules.ts');
const {getAbilityModifier}=require('../src/engine/core/ability-scores.ts');
const {PendingDice}=require('../src/engine/core/random.ts');
const {createGameDataRegistry}=require('../src/engine/data/registry.ts');

const readData=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../public/data',name+'.json'),'utf8'));
const registry=createGameDataRegistry(...['pokemon_master_list','move_list','nature_list'].map(readData));
const scores=Object.fromEntries(['str','dex','con','int','wis','cha'].map(key=>[key,{value:10}]));
const roster=Array.from({length:12},(_,index)=>({
  id:String.fromCharCode(97+index),trainerId:index<7?'trainer-a':'trainer-b',
  trainerName:index<7?'Trainer A':'Trainer B',memberId:index<7?'member-a':'member-b',name:'Charmander',number:4,
  data:{level:1,current_level:null,armor_class:13,hit_points:36,current_hit_points:null,stats:scores,selected_moves:['Scratch']},
}));
const context={registry,roster};
const deep=value=>JSON.parse(JSON.stringify(value));
const pos=(x=0,y=0)=>({x,y,elevation:0});
const foe='generated-1-0';
const action=(s,c,faces=[],overrides={})=>applyV2Combat(s,s.version,c,{...context,...overrides},faces);
const run=(s,c,faces=[],overrides={})=>action(s,c,faces,overrides).result.state;
const current=s=>s.turn&&s.initiative[s.turn.slotIndex].id;
const actor=(s,id)=>s.combatants.find(a=>a.id===id);
const patchActor=(s,id,patch)=>({...s,combatants:s.combatants.map(a=>a.id===id?{...a,...patch}:a)});
const end=s=>run(s,{action:'end-turn',actorId:current(s)});
const register=(s,id,reserve=false)=>run(s,{action:'register',side:0,selection:{kind:'roster',pokemonId:id},reserve});
const generate=(s,speciesId='bulbasaur')=>run(s,{action:'register',side:1,selection:{kind:'species',speciesId}});
const policy=(s,policies)=>run(s,{action:'encounter-policy',policies});
const blank=(mode='manual')=>createV2Encounter('campaign','encounter','wild',42,createRulesetSnapshot('classic',{rollMode:mode}));
const start=(s,faces)=>run(s,{action:'start'},faces);
const fixture=()=>generate(register(register(blank(),'a'),'b',true));
const attack=(s,id,targetId)=>({action:'attack',actorId:id,targetId,moveId:'scratch'});
const scope=s=>({id:s.id,campaignId:s.campaignId,version:s.version,status:s.status});

{
  let setup=blank();
  for (const id of ['a','b','c','d','e','f','h']) setup=register(setup,id);
  for(let i=0;i<7;i++) setup=generate(setup);
  assert.equal(setup.combatants.length,14);
  assert.equal(setup.teams.length,2);
  const readiness=v2Readiness(setup,{'member-a':true,'unknown-member':true});
  assert.equal(readiness.total,2);
  assert.equal(readiness.ready,1);
  assert.equal(readiness.teams[0].selected,6);
  assert.equal(readiness.ownedActive,true);
  assert.equal(readiness.opponentActive,true);
  assert(setup.combatants.every(a=>a.kind==='pokemon'&&!Object.hasOwn(a,'trainerId')));
  assert.equal(setup.policies.activeLimitPerTeam,undefined);
  assert.throws(()=>register(setup,'g',true),/six Pokémon/);
  assert.throws(()=>register(setup,'a'),/Duplicate Pokémon/);
  assert.equal(roster.length,12);
  assert.throws(()=>policy(setup,{activeLimitPerSide:6}),/limit/);
  assert.throws(()=>policy(setup,{bagAccess:true}),/authoritative inventory/);
  assert.throws(()=>run(setup,{action:'trainer',actorId:'trainer-a'}),/Unsupported/);
  assert.throws(()=>run(setup,{action:'place',actorId:'trainer-a',position:pos()}),/Unknown/);
  const stable=[...setup.combatants].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const faces=stable.map(a=>10-getAbilityModifier(a.abilityScores.dex));
  const bytes=JSON.stringify(setup);
  assert.throws(()=>start(setup,faces.slice(0,-1)),PendingDice);
  assert.equal(JSON.stringify(setup),bytes);
  const started=action(setup,{action:'start'},faces);
  assert.deepEqual(action(deep(setup),{action:'start'},faces),started);
  let active=started.result.state;
  assert.equal(active.version,setup.version+1);
  assert.deepEqual(active.initiative.map(slot=>slot.id),stable.map(a=>a.id));
  assert(active.initiative.every(slot=>slot.initiative===10&&slot.combatantIds.length===1));
  assert.equal(Object.values(active.reactionAvailable).filter(Boolean).length,1);
  const actors=[];
  while(active.round===1){actors.push(current(active));active=end(active);}
  assert.deepEqual(actors,stable.map(a=>a.id));
  assert.equal(active.round,2);
  assert.equal(current(active),stable[0].id);
  assert.equal(active.turn.resources.actionAvailable,true);
  assert.equal(active.turn.resources.bonusActionAvailable,true);
  console.log('Pokémon-only setup, team capacity, larger sides, initiative ties and independent round order passed');
}

{
  const setup=fixture();
  const active=start(setup,[20,1]);
  assert.equal(current(active),'a');
  assert.equal(active.reactionAvailable[foe],false);
  const c={action:'switch',actorId:'a',incomingId:'b'};
  const dodged=run(active,{action:'dodge',actorId:'a'});
  assert.throws(()=>run(dodged,c,[10]),/already spent/);
  const unsuitable=patchActor(active,'a',{position:{...pos(),elevation:5},speed:{walking:30,flying:30}});
  assert.throws(()=>run(unsuitable,c,[10]),/cannot accept/);
  const poisoned=patchActor(active,'a',{nonvolatile:{kind:'poisoned',appliedRound:0}});
  const startBytes=JSON.stringify(poisoned);
  assert.throws(()=>run(poisoned,c),PendingDice);
  assert.equal(JSON.stringify(poisoned),startBytes);
  const switched=action(poisoned,c,[19]);
  let next=switched.result.state;
  assert.deepEqual(switched.result.events.entries,[{actorId:'b',initiative:19,eligibleRound:2,rolled:true,position:pos()}]);
  assert.equal(next.version,active.version+1);
  assert.equal(actor(next,'a').currentHP,34,'Outgoing turn end applies poison exactly once');
  assert.equal(actor(next,'a').nonvolatile.kind,'poisoned');
  assert.deepEqual(actor(next,'a').pokemon.learnedMoves,actor(active,'a').pokemon.learnedMoves);
  assert.equal(actor(next,'a').position,undefined);
  assert.equal(next.reactionAvailable.a,false);
  assert.equal(next.reactionAvailable.b,false);
  assert.equal(current(next),foe);
  assert.throws(()=>run(next,{action:'dodge',actorId:'b'}),/not in its turn/);
  assert.throws(()=>applyV2Combat(next,active.version,c,context,[19]),/Stale/);
  next=end(next);
  assert.equal(next.round,2);
  assert.equal(current(next),'b');
  assert.equal(next.reactionAvailable.b,true);
  assert.equal(next.turn.resources.actionAvailable,true);
  const reentry=action(next,{action:'switch',actorId:'b',incomingId:'a'});
  assert.deepEqual(reentry.result.events.entries,[{actorId:'a',initiative:20,eligibleRound:3,rolled:false,position:pos()}]);
  assert.equal(reentry.rolls.length,0);
  assert.equal(reentry.result.state.reactionAvailable.a,false);
  assert.equal(actor(reentry.result.state,'a').currentHP,34);
  assert.equal(actor(reentry.result.state,'a').entry.lastTurnRound,1);
  assert.equal(reentry.result.state.rngState,next.rngState);
  console.log('Round-one switch, spent action, blocked and stale rollback, status/PP retention and no reroll passed');
}

{
  const state=start(fixture(),[20,1]);
  const deploy={action:'deploy',actorId:'a',incomingId:'b',position:pos(0,5)};
  assert.throws(()=>run(state,deploy,[20]),/disabled/);
  const setup=policy(fixture(),{allowAdditionalDeployment:true,spawnCells:{'side-0':[pos(0,5)]}});
  const opened=start(setup,[20,1]);
  assert.throws(()=>run(opened,{...deploy,position:pos(5,0)},[20]),/Invalid spawn/);
  assert.throws(()=>run(opened,{action:'encounter-policy',policies:{allowAdditionalDeployment:false}}),/Setup only/);
  const saved=run(opened,deploy,[20]);
  assert.equal(current(saved),'a');
  assert.equal(saved.turn.resources.actionAvailable,false);
  assert.equal(saved.turn.resources.bonusActionAvailable,true);
  assert.equal(saved.reactionAvailable.b,false);
  assert.equal(actor(saved,'b').entry.eligibleRound,2);
  assert.throws(()=>run(saved,{action:'switch',actorId:'a',incomingId:'b'}),/Eligible reserve/);
  assert.throws(()=>run(saved,{action:'dodge',actorId:'a'}),/already spent/);
  assert.throws(()=>run(saved,{action:'deploy',actorId:'b',incomingId:'a',position:pos(0,5)}),/not in its turn/);
  const capped=policy(setup,{activeLimitPerTeam:1});
  assert.throws(()=>run(start(capped,[20,1]),deploy,[20]),/deployment limit/);
  console.log('Optional deployment, spawn cells, action debit, frozen policy and capacity passed');
}

{
  const setup=fixture();
  let active=start(setup,[20,1]);
  active=patchActor(active,'a',{pokemon:{...actor(active,'a').pokemon,learnedMoves:[{moveId:'u-turn',pp:{kind:'limited',remaining:3}}]}});
  const use={action:'attack',actorId:'a',targetId:foe,moveId:'u-turn'};
  const used=action(active,use,[19,4]).result.state;
  assert.deepEqual(used.pendingMoveSwitches,[{targetId:'a',kind:'self'}]);
  assert.equal(actor(used,'a').pokemon.learnedMoves[0].pp.remaining,2,'Move PP is spent exactly once before choice');
  assert.equal(used.turn.resources.actionAvailable,false,'The move spends the action once');
  assert.equal(actor(used,'a').deployment,'active','Choice point waits before replacement');
  assert.throws(()=>run(used,{action:'end-turn',actorId:'a'}),/pending move replacement/);
  assert.throws(()=>run(used,{action:'resolve-move-switch',outgoingId:'a',incomingId:foe}),/Eligible reserve/);
  const picked=run(deep(used),{action:'resolve-move-switch',outgoingId:'a',incomingId:'b'},[13]);
  const replay=run(deep(used),{action:'resolve-move-switch',outgoingId:'a',incomingId:'b'},[13]);
  assert.deepEqual(deep(picked),deep(replay),'Reserve selection and entry initiative replay deterministically');
  assert.equal(actor(picked,'a').deployment,'recalled');
  assert.equal(actor(picked,'b').deployment,'active');
  assert.equal(actor(picked,'a').pokemon.learnedMoves[0].pp.remaining,2);
  assert.notEqual(current(picked),'a','U-turn settles its switching turn once');
  const declined=run(deep(used),{action:'resolve-move-switch',outgoingId:'a'});
  assert.equal(declined.pendingMoveSwitches.length,0,'Cancellation declines the switch without rolling back the move');
  assert.equal(actor(declined,'a').deployment,'active');
  assert.equal(actor(declined,'a').pokemon.learnedMoves[0].pp.remaining,2);
  assert.deepEqual(readV2Snapshot(deep(used)),deep(used),'Choice point remains serializable');
  console.log('Player-selected move replacement, roster validation, cancellation, action/PP accounting and deterministic replay passed');
}

{
  const kill=s=>run(s,{action:'ruling',actorId:foe,targetId:'a',amount:40,moveId:'struggle',reason:'Fixture faint'});
  const begin=setup=>start(setup,[1,20]);
  const replace={action:'replace-fainted',outgoingId:'a',incomingId:'b'};
  const free=kill(begin(fixture()));
  assert.deepEqual(free.pendingReplacements,['a']);
  const replaced=run(free,replace,[13]);
  assert.deepEqual(replaced.turn.resources,free.turn.resources,'Free replacement does not charge the enemy turn');
  assert.deepEqual(actor(replaced,'b').position,actor(free,'a').position);
  assert.equal(actor(replaced,'b').entry.eligibleRound,2);
  assert.equal(replaced.reactionAvailable.b,false);
  assert.throws(()=>run(replaced,replace),/No pending/);
  const needsSelection=kill(begin(fixture()));
  const parked=run(needsSelection,{action:'move',actorId:foe,path:[pos()]});
  assert.throws(()=>run(parked,replace,[13]),/Select an eligible/);
  const manual=run(parked,{...replace,position:pos(0,5)},[13]);
  assert.deepEqual(actor(manual,'b').position,pos(0,5));
  const auto=run(parked,replace,[13],{automated:true});
  assert.deepEqual(actor(auto,'b').position,pos(-30,-30));
  assert.deepEqual(deep(run(deep(parked),replace,[13],{automated:true})),deep(auto));

  const confined=kill(begin(policy(fixture(),{spawnCells:{'side-0':[]}})));
  const blocked=run(confined,{action:'move',actorId:foe,path:[pos()]});
  const bytes=JSON.stringify(blocked);
  assert.throws(()=>run(blocked,replace,[13]),/remains pending/);
  assert.equal(JSON.stringify(blocked),bytes);
  const future=end(blocked);
  assert.deepEqual(future.pendingReplacements,['a']);
  assert.equal(current(future),foe);
  assert.equal(future.round,2,'Blocked replacement leaves other legal turns available');
  const vacant=run(future,{action:'move',actorId:foe,path:[pos(5)]});
  const waiting=end(vacant);
  assert.equal(waiting.turn,undefined,'A placeable pending replacement pauses round advancement');
  const paused=transitionV2Encounter(waiting,'pause',waiting.version);
  const resumed=transitionV2Encounter(deep(paused),'resume',paused.version);
  assert.deepEqual(resumed.pendingReplacements,['a']);
  assert.equal(resumed.round,waiting.round);
  assert.equal(resumed.turn,undefined);
  const ready=run(resumed,replace,[20]);
  assert.equal(ready.round,3);
  assert.equal(current(ready),foe,'The foe retains its higher initiative total');
  assert.equal(ready.reactionAvailable.b,false);
  const firstReserveTurn=end(ready);
  assert.equal(current(firstReserveTurn),'b');
  assert.equal(firstReserveTurn.reactionAvailable.b,true);
  const decline=run(waiting,{action:'decline-replacement',outgoingId:'a'});
  assert.deepEqual(decline.result,{kind:'victory',winner:'side-1'});
  console.log('Free replacement, fallback, deterministic automated placement, blocked recovery and decline passed');
}

{
  let setup=generate(register(register(blank(),'a'),'b'));
  setup=run(setup,{action:'map',terrain:{'10,0':'difficult','15,0':'wall'}});
  const foeTurn=end(end(start(setup,[20,15,1])));
  assert.equal(current(foeTurn),foe);
  assert.equal(foeTurn.reactionAvailable.a,true);
  const blocked={action:'move',actorId:foe,path:[pos(10),pos(15)],decline:true};
  assert.throws(()=>run(foeTurn,blocked),/Insufficient movement/);
  const move={action:'move',actorId:foe,path:[pos(10)],reactions:[{actorId:'a',moveId:'scratch'}],decline:true};
  const next=run(foeTurn,move,[16,3]);
  assert.equal(next.reactionAvailable.a,false);
  assert.equal(next.reactionAvailable.b,true);
  assert.equal(next.turn.movementRemaining[foe],foeTurn.turn.movementRemaining[foe]-10);
  assert(actor(next,foe).currentHP<actor(foeTurn,foe).currentHP);
  const returned=run(next,{action:'move',actorId:foe,path:[pos(5)]});
  assert.throws(()=>run(returned,move,[16,3]),/Invalid opportunity choice/);
  assert.equal(end(returned).reactionAvailable.a,true);
  console.log('Shared terrain and opportunity reactions preserve independent spent reactions and movement');
}

{
  const state=end(start(fixture(),[1,20]));
  const allyMove={action:'move',actorId:'a',path:[pos(-5)]};
  const gm={memberId:'gm',manager:true,player:false,automated:false};
  assert.match(authorizeV2(state,null,gm,allyMove),/ownership/);
  assert.equal(authorizeV2(state,null,{...gm,override:true},allyMove),undefined);
  assert.match(authorizeV2(state,null,{...gm,automated:true,override:true},allyMove),/override/);
  assert.throws(()=>run(state,allyMove),/Opportunity attacks possible/);
  const automated=run(state,allyMove,[16,2],{automated:true});
  assert.equal(automated.reactionAvailable[foe],false);
  assert.equal(automated.reactionAvailable.a,true);
  assert.deepEqual(actor(automated,'a').position,pos(-5));
  console.log('Automated enemy reaction and explicit human GM authority passed');
}

{
  const physical=fixture();
  assert.throws(()=>start(physical,[null,1]),/Digital substitution disabled/);
  const hybrid=run(physical,{action:'configure',dice:'hybrid'});
  const mixed=action(hybrid,{action:'start'},[null,1]);
  const replay=action(deep(hybrid),{action:'start'},[null,1]);
  assert.deepEqual(deep(mixed),deep(replay));
  assert.equal(mixed.rolls.length,2);
  assert.equal(mixed.rolls[1].value,1);
  assert.equal(mixed.result.state.rules.rollMode,'manual');
  assert.equal(mixed.result.state.hybridDice,true);
  console.log('Hybrid physical and digital initiative replay passed');
}

{
  const opened=start(generate(register(blank('automatic'),'a')));
  const enemyTurn=current(opened)===foe?opened:end(opened);
  assert.throws(()=>run(enemyTurn,{action:'ai',actorId:foe}),/AI actor unavailable/);
  const decision=action(enemyTurn,{action:'ai',actorId:foe},[],{automated:true});
  assert.equal(decision.result.state.version,enemyTurn.version+1);
  assert.match(decision.result.message,/^AI:/);
  assert.deepEqual(deep(action(deep(enemyTurn),{action:'ai',actorId:foe},[],{automated:true})),deep(decision));
  console.log('Rule-based opponent AI uses the validated v2 scheduler and replay path');
}

function legacyView(state) {
  const {modelVersion,policies,teams,round,nextIndex,nextOpponentId,pendingReplacements,...rest}=state;
  return {...rest,rules:sharedRules(state.rules),combatants:state.combatants.map(({teamId,entry,...a})=>a)};
}

{
  const initial=start(fixture(),[20,1]);
  const limited={moveId:'scratch',pp:{kind:'limited',remaining:2}};
  const active=patchActor(initial,'a',{pokemon:{...actor(initial,'a').pokemon,learnedMoves:[limited]}});
  assert.throws(()=>run(active,attack(active,'a',''),[16,3]),/Unknown Pokémon/);
  const command=attack(active,'a',foe);
  const faces=[16,3];
  const legacy=legacyView(active);
  const before=run(active,command,faces);
  const after=applyCombat(legacy,registry,command,[],'normal',false,faces);
  for(const id of ['a',foe]){
    assert.equal(actor(before,id).currentHP,actor(after.result.state,id).currentHP);
    assert.deepEqual(actor(before,id).pokemon.learnedMoves,actor(after.result.state,id).pokemon.learnedMoves);
  }
  assert(actor(before,foe).currentHP<actor(active,foe).currentHP);
  assert.equal(actor(before,'a').pokemon.learnedMoves[0].pp.remaining,1);
  assert.equal(actor(active,'a').pokemon.learnedMoves[0].pp.remaining,2);
  assert.equal(before.rngState,after.result.state.rngState);
  assert.deepEqual(before.turn.resources,after.result.state.turn.resources);
  assert.equal(readV2Snapshot(deep(before)).modelVersion,2);
  assert.equal(Object.hasOwn(publicV2Encounter(before),'rngState'),false);
  assert.deepEqual(publicV2Encounter(before).teams,before.teams);
  assert.deepEqual(decodeCombatSnapshot(deep(legacy),scope(legacy)),deep(legacy));
  const paused=transitionV2Encounter(before,'pause',before.version);
  assert.deepEqual(decodeCombatSnapshot(deep(paused),scope(paused)),deep(paused));
  assert.throws(()=>decodeCombatSnapshot(deep(paused),{...scope(paused),campaignId:'wrong'}),/envelope/);
  assert.throws(()=>decodeCombatSnapshot({...deep(paused),modelVersion:'2'}),/Unsupported/);
  assert.throws(()=>decodeCombatSnapshot({...deep(paused),modelVersion:3}),/Unsupported/);
  const {modelVersion,...missing}=deep(paused);
  assert.throws(()=>decodeCombatSnapshot(missing),/missing its v2 discriminator/);
  assert.throws(()=>decodeCombatSnapshot({...missing,modelVersion:1}),/missing its v2 discriminator/);
  assert.throws(()=>readV2Snapshot(patchActor(active,'a',{kind:'trainer'})),/Invalid Pokémon/);
  assert.throws(()=>readV2Snapshot(patchActor(active,'a',{trainerId:'fake'})),/Invalid Pokémon/);
  assert.throws(()=>readV2Snapshot({...active,reactionAvailable:{...active.reactionAvailable,[foe]:true}}),/reaction budget/);
  assert.throws(()=>applyCombat(active,registry,command,[],'normal',false,faces),/Unsupported legacy/);
  const roundTrip=deep(paused);
  assert.deepEqual(transitionV2Encounter(roundTrip,'resume',roundTrip.version).turn,before.turn);
  console.log('V1/V2 damage and PP equivalence, deterministic RNG and strict persistence round trips passed');
}

{
  let active=start(generate(register(blank(),'a')),[20,1]);
  active=patchActor(active,'a',{currentHP:1});
  active=patchActor(active,foe,{currentHP:1,pokemon:{...actor(active,foe).pokemon,speciesId:'stunky',abilityId:'aftermath'}});
  const completed=run(active,attack(active,'a',foe),[19,6]);
  assert.equal(actor(completed,'a').currentHP,0);
  assert.equal(actor(completed,foe).currentHP,0);
  assert.deepEqual(completed.result,{kind:'draw',winner:null});
  assert.deepEqual(readV2Snapshot(deep(completed)),deep(completed));
  console.log('Simultaneous fainting resolves once after damage and retaliation passed');
}

if (process.env.RF2B_VERIFY_DISPOSABLE_DB === 'true') {
  verifyPostgres().catch(error => { console.error(error); process.exitCode=1; });
}

async function verifyPostgres() {
  const url=new URL(process.env.RF2B_DATABASE_URL);
  if (url.protocol!=='postgresql:' || url.hostname!=='127.0.0.1' || url.pathname!=='/rf2b') {
    throw Error('Provide the loopback disposable rf2b database using RF2B_DATABASE_URL');
  }
  const {Client}=require('pg');
  const {randomUUID}=require('node:crypto');
  const db=new Client({connectionString:url.href,connectionTimeoutMillis:3000});
  await db.connect();
  try{
    const [database]= (await db.query('select current_database() as name')).rows;
    assert.equal(database.name,'rf2b');
    const initialCounts=(await db.query('select count(*)::int as value from campaign_encounters')).rows[0].value;
    await db.query('begin');
    const user='rf2b-fixture-'+randomUUID();
    const campaignId=randomUUID(), id=randomUUID(), legacyId=randomUUID();
    await db.query('insert into users(id,name) values($1,$2)',[user,'RF.2B fixture']);
    await db.query("insert into campaigns(id,owner_id,name,settings) values($1,$2,'RF.2B fixture','{}')",[campaignId,user]);
    const setup={...fixture(),id,campaignId};
    const legacy={...legacyView(start(setup,[20,1])),id:legacyId};
    for(const state of [setup,legacy]){
      await db.query('insert into campaign_encounters(id,campaign_id,created_by,status,version,state) values($1,$2,$3,$4,$5,$6)',
        [state.id,campaignId,user,state.status,state.version,JSON.stringify(state)]);
    }
    const get=async encounterId=>{
      const row=(await db.query('select id,campaign_id as "campaignId",status,version,state from campaign_encounters where id=$1',[encounterId])).rows[0];
      return decodeCombatSnapshot(row.state,row);
    };
    const storedSetup=await get(id);
    assert.deepEqual(storedSetup,deep(setup));
    const active=start(storedSetup,[20,1]);
    const committed=action(active,{action:'switch',actorId:'a',incomingId:'b'},[19]);
    const next=committed.result.state;
    const update=revision=>db.query("update campaign_encounters set status=$1,version=$2,state=$3 where id=$4 and version=$5 and state->>'modelVersion'='2'",
      [next.status,next.version,JSON.stringify(next),id,revision]);
    // Store the start and switch as separate revisions, mirroring the future service's write preconditions.
    const started=await db.query('update campaign_encounters set status=$1,version=$2,state=$3 where id=$4 and version=$5',
      [active.status,active.version,JSON.stringify(active),id,setup.version]);
    assert.equal(started.rowCount,1);
    await db.query("insert into campaign_encounter_events(encounter_id,version,actor_id,kind) values($1,$2,$3,'start')",[id,active.version,user]);
    assert.equal((await update(active.version)).rowCount,1);
    await db.query("insert into campaign_encounter_events(encounter_id,version,actor_id,kind,details) values($1,$2,$3,'switch',$4)",
      [id,next.version,user,JSON.stringify(committed.result.events)]);
    assert.equal((await update(active.version)).rowCount,0,'A stale writer cannot replace the committed state');
    assert.deepEqual(await get(id),deep(next));
    assert.deepEqual(await get(legacyId),deep(legacy));
    const events=(await db.query('select version,kind,details from campaign_encounter_events where encounter_id=$1 order by version',[id])).rows;
    assert.deepEqual(events,[{version:active.version,kind:'start',details:null},{version:next.version,kind:'switch',details:committed.result.events}]);
    await db.query('rollback');
    assert.equal((await db.query('select count(*)::int as value from campaign_encounters')).rows[0].value,initialCounts);
    console.log('Disposable PostgreSQL JSONB v1/v2 round trip, optimistic revision, event order and rollback passed');
  }finally{
    await db.query('rollback').catch(()=>{});
    await db.end();
  }
}
