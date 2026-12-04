// Focused worker gate. Full automation and smoke remain mandatory at coordinator integration.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..');process.chdir(root);
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const assignment=load('docs/implementation/parallel-workers/bulk-assignments.json');
const [key,...args]=process.argv.slice(2),worker=assignment.workers.find(w=>w.key===key);
assert(worker,'Supply worker key: '+assignment.workers.map(w=>w.key).join(', '));
const finish=args.includes('--finish'),tests=[...new Set(args.filter(a=>a!=='--finish'))];
assert(tests.length,'Supply at least one relevant focused test (tests/*.test.cjs)');
for(const t of tests)assert(/^tests\/[a-zA-Z0-9._-]+\.test\.cjs$/.test(t)&&fs.statSync(t).isFile(),'Invalid focused test '+t);
function git(args){return cp.execFileSync('git',args,{encoding:'utf8'}).trim()}
assert.equal(git(['branch','--show-current']),worker.branch,'Wrong worker branch');
function run(file,...args){console.log('\n=== node '+[file,...args].join(' ')+' ===');const result=cp.spawnSync(process.execPath,[file,...args],{cwd:root,stdio:'inherit',timeout:240000});if(result.error)throw result.error;assert.equal(result.status,0,file+' failed');}
run('scripts/compile-handbook-moves.cjs','--write');
run('tests/move-coverage.test.cjs','--audit');
run('scripts/audit-move-capabilities.cjs','--write');
const baseline=JSON.parse(git(['show',assignment.baseGameplayCommit+':docs/implementation/move-capability-audit.json']));
const audit=load('docs/implementation/move-capability-audit.json');
const live=new Map(audit.catalog.map(m=>[m.id,m])),owned=new Set(worker.ids);
const added=baseline.catalog.filter(m=>m.path==='pending'&&live.get(m.id)?.path!=='pending').map(m=>m.id);
assert.deepEqual(baseline.catalog.filter(m=>m.path!=='pending'&&live.get(m.id)?.path==='pending').map(m=>m.id),[],'Existing move lost');
assert.deepEqual(added.filter(id=>!owned.has(id)),[],'Unassigned move enabled');
assert.equal(live.size,baseline.catalog.length);
for(const m of baseline.catalog)assert.equal(live.get(m.id)?.sourceHash,m.sourceHash,'Source changed: '+m.id);
const ledger=load('docs/implementation/verified-handbook-moves.json');
for(const [id,h] of Object.entries(ledger.moves))assert.equal(live.get(id)?.sourceHash,h,'Bad verified ledger pin: '+id);
for(const k of Object.keys(ledger))assert(['edition','source','scope','checks','moves'].includes(k),'Misplaced ledger entry: '+k);
run('scripts/inspect-normalized-pending-moves.cjs','--summary');
for(const t of tests)run(t);
run('node_modules/typescript/lib/tsc.js','--noEmit','--incremental','false');
git(['diff','--check']);git(['diff','--cached','--check']);
if(finish){
 run('scripts/test-engine.mjs');
 run('tests/rf2b-v2-combat.test.cjs');
 run('scripts/test-phase-7a.cjs');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pokemon-worker-'+key+'-'));
 const candidate=path.join(tmp,'candidate.json');
 run('scripts/capture-move-parity.cjs',candidate);
 run('scripts/compare-expanded-move-parity.cjs','docs/implementation/parallel-workers/'+assignment.parityBaseline,candidate);
 console.log('Parity candidate: '+candidate);
}
console.log(JSON.stringify({validation:'PASS',gate:finish?'worker-final':'focused-family',worker:key,assigned:worker.ids.length,implemented:added,remaining:worker.ids.filter(id=>live.get(id).path==='pending'),focusedTests:tests,consolidatedAutomationRequired:true},null,2));
