const ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {createGameDataRegistry}=require('../src/engine/data/registry.ts');
const {createEncounter}=require('../src/engine/core/encounter.ts');
const {createRulesetSnapshot}=require('../src/engine/core/rules.ts');
const {applyCombat}=require('../src/engine/core/persistent-combat.ts');
const {publicEncounter}=require('../src/engine/core/persistent-lifecycle.ts');
const r=createGameDataRegistry(...['pokemon_master_list','move_list','nature_list'].map(n=>JSON.parse(fs.readFileSync(`${__dirname}/../public/data/${n}.json`))));
let s=createEncounter('test','wild',createRulesetSnapshot(),123), count=0;
const run=c=>applyCombat(s,r,c,[],'normal',true);
const check=(a,b)=>{assert.equal(a,b);count++};const rejects=(c)=>{assert.throws(()=>run(c));count++};
rejects({action:'start'});rejects({action:'register',side:0,selection:{kind:'species',speciesId:'unknown'}});rejects({action:'register',side:0,selection:{kind:'roster',pokemonId:'missing'}});
for(const [side,speciesId] of [[0,'charmander'],[1,'bulbasaur']])s=run({action:'register',side,selection:{kind:'species',speciesId}}).result.state;
check(s.combatants.length,2);check(s.version,2);const started=run({action:'start'});s=started.result.state;check(s.status,'active');check(started.rolls.length,2);check('rngState' in publicEncounter(s),false);rejects({action:'start'});rejects({action:'attack',actorId:'unknown',targetId:'generated-1-0',moveId:'tackle'});
const actor=s.initiative[s.turn.slotIndex].combatantIds[0];const other=s.combatants.find(x=>x.id!==actor);rejects({action:'attack',actorId:actor,targetId:actor,moveId:'tackle'});rejects({action:'move',actorId:actor,path:[{x:500,y:0,elevation:0}]});
const cmd={action:'attack',actorId:actor,targetId:other.id,moveId:s.combatants.find(x=>x.id===actor).pokemon.learnedMoves[0].moveId};
const a=run(cmd),b=run(cmd);assert.deepEqual(a,b);count++;check(a.result.state.version>s.version,true);check(a.rolls.length>0,true);s=a.result.state;
if(s.status==='active'){rejects(cmd);s=run({action:'end-turn',actorId:actor}).result.state;check(s.status,'active');const next=s.initiative[s.turn.slotIndex].combatantIds[0];if(next==='generated-1-0'){const ai=run({action:'ai',actorId:next});check(ai.result.state.version>s.version,true);}else rejects({action:'ai',actorId:next});}
console.log(`${count} Phase 7B assertions passed`);
