// Internal combat lab. No HTTP, database, saved campaigns or network dependencies.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
if(!require.extensions['.ts'])require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const core=p=>require(path.join(root,'src/engine/core',p+'.ts'));
const {createGameDataRegistry}=require(path.join(root,'src/engine/data/registry.ts'));
const registry=createGameDataRegistry(...['pokemon_master_list','move_list','nature_list'].map(n=>require(path.join(root,'public/data',n+'.json'))));
const {createV2Encounter,readV2Snapshot}=core('v2/snapshot'),{applyV2Combat}=core('v2/combat'),{createRulesetSnapshot}=core('rules'),{PendingDice}=core('random'),{supportedBattleMoves}=core('battle'),{battleTargetMode,supportMoves}=core('support-moves'),{effectiveAC,effectiveSpeed}=core('defensive-effects'),{areaMoves}=core('area-moves'),{reactionMoveIds}=core('move-reactions');
const defaults={str:10,dex:10,con:10,int:10,wis:10,cha:10};
const clone=x=>JSON.parse(JSON.stringify(x));
function makeActor(id,side,spec={}){
 const species=registry.getSpecies(spec.species??(side===0?'exeggcute':'squirtle'));if(!species)throw Error('Unknown species');
 const level=spec.level??1,maximumHP=spec.maxHP??200,currentHP=spec.hp??maximumHP,abilityScores={...defaults,...spec.scores},armorClass=spec.ac??10;
 const learnedMoves=(spec.moves??['tackle']).map(entry=>{const opt=typeof entry==='string'?{id:entry}:entry,m=registry.getMove(opt.id);if(!m)throw Error('Unknown move '+opt.id);return {moveId:m.id,pp:opt.pp===undefined&&m.pp.kind==='unlimited'?{kind:'unlimited'}:{kind:'limited',remaining:opt.pp??(m.pp.maximum??3)}};});
 if(new Set(learnedMoves.map(m=>m.moveId)).size!==learnedMoves.length)throw Error('Duplicate moves');
 const abilityId=spec.ability;if(abilityId&&!registry.getSpeciesAbility(species.id,abilityId))throw Error('Unknown species ability');
 const pokemon={id,speciesId:species.id,level,xp:0,abilityScores,armorClass,maximumHP,currentHP,learnedMoves,...(abilityId?{abilityId}:{}),...(spec.heldItemId?{heldItemId:spec.heldItemId}:{}),...(spec.loyalty!==undefined?{loyalty:spec.loyalty}:{})};
 return {...pokemon,kind:'pokemon',name:species.name,sideId:'side-'+side,...(side===0?{teamId:'lab-team'}:{}),deployment:'active',speed:{...species.speed,...spec.speed},temporaryHP:spec.tempHP??0,position:spec.position??{x:side*5,y:0,elevation:0},volatile:spec.volatile??[],...(spec.nonvolatile?{nonvolatile:spec.nonvolatile}:{}),...(spec.modifiers?{modifiers:spec.modifiers}:{}),pokemon};
}
function command(state,cmd,options={}){
 const before=clone(state),faces=[...(options.faces??[])],policy=options.policy??'strict';
 if(!['strict','min','max','mid','seeded','hit','miss'].includes(policy))throw Error('Unknown dice policy');
 const limit=options.maxRolls??256;if(!Number.isSafeInteger(limit)||limit<1||limit>1024)throw Error('Invalid dice limit');
 for(;;){
  let response;
  try{response=applyV2Combat(state,state.version,cmd,{registry},faces);}
  catch(err){
   assert.deepEqual(clone(state),before,'Failed command mutated input');
   if(!(err instanceof PendingDice)||policy==='strict')throw err;
   if(faces.length>=limit)throw Error('Dice budget exhausted: '+cmd.action);
   const p=err.prompt,attack=/attack roll/i.test(p.label);
   const value=policy==='min'?p.min:policy==='max'?p.max:policy==='mid'?Math.floor((p.min+p.max)/2):policy==='hit'&&attack?p.max:policy==='miss'&&attack?p.min:p.value;
   faces.push(value);continue;
  }
  assert.deepEqual(clone(state),before,'Command mutated input');
  assert.equal(response.result.state.version,state.version+1);
  const replay=applyV2Combat(readV2Snapshot(clone(before)),state.version,cmd,{registry},faces);
  assert.deepEqual(clone(replay),clone(response),'Replay mismatch');
  return {...response,faces};
 }
}
function create(spec={}){
 let s=createV2Encounter('internal-lab','fixture','custom',spec.seed??42,createRulesetSnapshot('classic',{abilities:false,rollMode:'manual',...spec.rules,trackPP:true}));
 s={...s,teams:[{id:'lab-team',memberId:'lab-member',trainerName:'Internal fixture',sideId:'side-0'}],combatants:[makeActor('a',0,spec.a),makeActor('b',1,spec.b),...(spec.extra??[]).map(x=>{const actor=makeActor(x.id,x.side,x.spec);return x.reserve?{...actor,deployment:'recalled',position:undefined}:actor})],...(spec.terrain?{battlefieldTerrain:spec.terrain}:{}),...(spec.environment?{environment:spec.environment}:{})};
 s=readV2Snapshot(s);
 return command(s,{action:'start'},{faces:spec.initiative??[20,1],policy:spec.startPolicy??'seeded'}).result.state;
}
function summary(s){
 return {version:s.version,status:s.status,round:s.round,turn:s.turn&&{actor:s.initiative[s.turn.slotIndex].id,resources:s.turn.resources,movement:s.turn.movementRemaining},pokemon:Object.fromEntries(s.combatants.map(p=>[p.id,{species:p.pokemon.speciesId,level:p.level,hp:p.currentHP,maxHP:p.maximumHP,tempHP:p.temporaryHP,ac:effectiveAC(p,{...s,rules:{...s.rules,activePokemonLimit:6}}),speed:effectiveSpeed(p,'walking',{...s,rules:{...s.rules,activePokemonLimit:6}}),pp:Object.fromEntries(p.pokemon.learnedMoves.map(m=>[m.moveId,m.pp.kind==='limited'?m.pp.remaining:'unlimited'])),nonvolatile:p.nonvolatile?.kind??null,volatile:p.volatile.map(x=>x.kind),modifiers:p.modifiers??[],position:p.position}])),result:s.result};
}
function check(obj,expected){
 for(const [key,value] of Object.entries(expected??{})){
  const actual=key.split('.').reduce((x,k)=>x?.[k],obj);assert.deepEqual(actual,value,'Assertion '+key);
 }
}
function run(spec){
 let state=create(spec),steps=[];
 check(summary(state),spec.expectInitial);
 for(const [i,step] of (spec.steps??[]).entries()){
  const cmd={...step.command},actor=state.initiative[state.turn?.slotIndex]?.id;
  if(cmd.actorId==='current')cmd.actorId=actor;
  const planActor=state.combatants.find(p=>p.id===cmd.actorId);
  const charging= supportMoves[cmd.moveId]?.effect==='charge'&&!planActor?.modifiers?.some(m=>m.moveId===cmd.moveId&&(m.kind==='move-charge'||m.kind==='bide'||m.kind==='phase-charge')&&m.amount===1)&&!(['solar-beam','solar-blade'].includes(cmd.moveId)&&state.environment?.weather==='sun');
  if(cmd.action==='attack'&&areaMoves[cmd.moveId]?.pointRange!==undefined&&state.rules.battlefield==='grid'&&!cmd.areaPoint&&!charging)cmd.areaPoint=state.combatants.find(p=>p.kind==='pokemon'&&p.id!==cmd.actorId&&p.position)?.position;
  if(cmd.action==='attack'&&supportMoves[cmd.moveId]?.effect==='zone'&&state.rules.battlefield==='grid'&&!cmd.areaPoint)cmd.areaPoint=state.combatants.find(p=>p.id===cmd.actorId)?.position;
  if(cmd.action==='attack'&&!cmd.targetId){const mode=battleTargetMode(cmd.moveId);cmd.targetId=['self','any','ally'].includes(mode)?cmd.actorId:cmd.actorId==='a'?'b':'a';}
  const before=clone(state);
  if(step.error){
   assert.throws(()=>command(state,cmd,step),e=>e.message.includes(step.error),'Expected error at step '+(i+1));assert.deepEqual(clone(state),before);steps.push({command:cmd,expectedError:step.error});continue;
  }
  const r=command(state,cmd,step);state=r.result.state;
  const record={command:cmd,faces:r.faces,rolls:r.rolls,message:r.result.message,events:r.result.events,state:summary(state)};
  check(record,step.expect);steps.push(record);
 }
 return {name:spec.name??'fixture',steps,final:summary(state)};
}
function batch(specs){
 if(!Array.isArray(specs)||specs.length>500)throw Error('Expected at most 500 scenarios');
 const results=specs.map(spec=>{try{return {pass:true,...run(spec)};}catch(e){return {pass:false,name:spec.name,error:e.message,...(e instanceof PendingDice?{prompt:e.prompt}:{})};}});
 return {passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length,results};
}
function smoke(levels=[1]){
 if(!Array.isArray(levels)||!levels.length||levels.length>20||levels.some(n=>!Number.isInteger(n)||n<1||n>20))throw Error('Invalid smoke levels');
 const runs=levels.map(level=>smokeLevel(level));return {passed:runs.reduce((a,r)=>a+r.passed,0),failed:runs.reduce((a,r)=>a+r.failed,0),levels:runs,note:'Smoke execution only; not handbook-rule acceptance.'};
}
function smokeLevel(level){
 const fixtureChoices=require('./move-fixture-choices.cjs');
 const specs=supportedBattleMoves().filter(id=>id!=='struggle'&&(!reactionMoveIds.includes(id)||id==='shell-trap')).map(id=>fixtureChoices.setup(id,{name:id,a:{moves:[{id,pp:3}],hp:100,level,...(id==='snore'?{volatile:[{kind:'asleep',sourceId:'a',appliedRound:1,remainingRounds:3}]}:{}),...(['spit-up','swallow'].includes(id)?{modifiers:[{kind:'stockpile',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]}:{})},b:{hp:100,...(id==='synchronoise'?{species:'exeggcute'}:{}),...(['dream-eater','snore'].includes(id)?{volatile:[{kind:'asleep',sourceId:'a',appliedRound:1,remainingRounds:3}]}:{})},...(['aurora-veil','rain-dance','sunny-day'].includes(id)?{rules:{weather:true},environment:{weather:'hail',weatherUntil:10,terrain:'none',terrainUntil:0}}:{}),steps:[...fixtureChoices.steps(id),...(id==='endeavor'?[{command:{action:'end-turn',actorId:'a'}},{command:{action:'end-turn',actorId:'b'}}]:[]),{command:{action:'attack',actorId:'a',moveId:id,...(id==='bulk-up'?{buffChoice:'attack'}:id==='power-trick'?{buffChoice:'str'}:{}),...fixtureChoices.choices(id)},policy:'seeded'}]}));
 const chunks=[];for(let i=0;i<specs.length;i+=500)chunks.push(batch(specs.slice(i,i+500)));const r={passed:chunks.reduce((n,c)=>n+c.passed,0),failed:chunks.reduce((n,c)=>n+c.failed,0),results:chunks.flatMap(c=>c.results)};return {level,passed:r.passed,failed:r.failed,failures:r.results.filter(x=>!x.pass).map(({name,error,prompt})=>({name,error,prompt})),note:'Smoke execution only; not handbook-rule acceptance.'};
}
if(require.main===module){
 try{
  const args=process.argv.slice(2),mode=args[0];
  let result;
  if(mode==='--smoke')result=smoke(args[1]?args[1].split(',').map(Number):[1]);
  else if(mode==='--list')result={supported:supportedBattleMoves()};
  else if(mode==='--move'){const id=args[1];if(!id)throw Error('Move ID required');result=run({name:id,a:{moves:[{id,pp:3}],level:Number(args[2]??1)},steps:[{command:{action:'attack',actorId:'a',moveId:id},policy:args[3]??'seeded'}]});}
  else {const input=mode==='--stdin'?fs.readFileSync(0,'utf8'):mode==='--file'&&args[1]?fs.readFileSync(args[1],'utf8'):null;if(input===null)throw Error('Use --move ID [level] [policy], --list, --smoke, --file path or --stdin');const spec=JSON.parse(input.replace(/^\uFEFF/,''));result=Array.isArray(spec)?batch(spec):run(spec);}
  console.log(JSON.stringify(result,null,2));if(result.failed)process.exitCode=1;
 }catch(e){console.error(JSON.stringify({error:e.message,...(e instanceof PendingDice?{prompt:e.prompt}:{})},null,2));process.exitCode=1;}
}
module.exports={registry,create,command,summary,run,batch,smoke};
