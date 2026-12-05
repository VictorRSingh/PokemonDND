const assert=require('node:assert/strict');
const {registry,create}=require('../scripts/move-sandbox.cjs');
const manager=require('../src/engine/core/moves/MoveManager.ts');
const legacy=require('../src/engine/core/battle.ts');
const {reactionMoveIds}=require('../src/engine/core/move-reactions.ts');
const {customSupportDefinition,customSupportRules}=require('../src/engine/core/moves/definitions/custom-support.ts');
const audit=require('../docs/implementation/move-capability-audit.json');
const supported=manager.supportedBattleMoves();
assert.deepEqual(supported,legacy.supportedBattleMoves());
assert.equal(new Set(supported).size,supported.length);
assert(Object.isFrozen(supported));
let routed=0;
for(const item of audit.catalog){
 const plan=manager.getMovePlan(item.id);
 assert.equal(plan.kind!=='unsupported',supported.includes(item.id),item.id+' support');
 assert.equal(plan.kind==='unsupported',item.path==='pending',item.id+' audit');
 if(plan.kind!=='unsupported')routed++;
 if(reactionMoveIds.includes(item.id))assert.equal(plan.kind,item.id==='shell-trap'?'support':'reaction',item.id);
}
assert.equal(routed,audit.counts.automatedExecution);
for(const id of ['unknown-move-id','constructor','toString','__proto__'])assert.equal(manager.getMovePlan(id).kind,'unsupported',id);
assert(Object.isFrozen(manager.getMovePlan('tackle')));
assert.equal(manager.getMovePlan('tackle'),manager.getMovePlan('tackle'));
assert.throws(()=>manager.resolveMove(manager.getMovePlan('tackle'),{input:{moveId:'ember'}}),/does not match/);
assert.equal(manager.getMovePlan('struggle').kind,'direct');
for(const [id,kind] of [['tackle','direct'],['sonic-boom','area'],['growl','status'],['recover','support'],['protect','reaction']])assert.equal(manager.getMovePlan(id).kind,kind,id);
const actor=create().combatants[0];
for(const id of ['tackle','water-gun','recover','lock-on','mind-reader','aromatic-mist']){
 assert.equal(manager.battleMoveRange(registry,actor,id),legacy.battleMoveRange(registry,actor,id),id);
}
for(const id of Object.keys(customSupportRules)){
 const def=customSupportDefinition(id);
 assert.equal(def.id,id);assert.equal(typeof def.resolve,'function');
 assert.equal(manager.getMovePlan(id).kind,'support');
 assert.deepEqual(manager.getMovePlan(id).support,def.rule);
}
assert.equal(customSupportDefinition('missing'),undefined);
console.log('Move Manager: complete catalog routing, coverage parity, legacy API compatibility and custom support registration PASS');
