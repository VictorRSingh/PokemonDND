const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const use=(s,move)=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:move},{policy:'hit'}).result.state;
const end=(s,id)=>command(s,{action:'end-turn',actorId:id}).result.state;
let state=create({a:{species:'machop',scores:{str:18,dex:18},moves:['last-resort','tackle','scratch']},b:{species:'squirtle'}});
assert.throws(()=>use(state,'last-resort'),/Last Resort requires using every other known move/);
state=use(state,'tackle');
assert(actor(state).usedMoveIds.includes('tackle'));
assert.throws(()=>use(state,'last-resort'),/Last Resort requires using every other known move/);
state=end(state,'a');state=end(state,'b');
state=use(state,'scratch');
state=end(state,'a');state=end(state,'b');
const hp=state.combatants.find(c=>c.id==='b').currentHP;
state=use(state,'last-resort');
assert(state.combatants.find(c=>c.id==='b').currentHP<hp);
assert.deepEqual(new Set(actor(state).usedMoveIds),new Set(['tackle','scratch','last-resort']));
function actor(s){return s.combatants.find(c=>c.id==='a')}
console.log('Last Resort requires prior use of every other known move and resolves after history is complete PASS');
