const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const at=x=>({x,y:0,elevation:0});
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const use=(s,options={})=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'explosion',areaPoint:at(5)},options).result;

const initial=create({a:{moves:['explosion'],position:at(0)},b:{position:at(5)},extra:[
 {id:'c',side:0,spec:{position:at(10)}},{id:'d',side:1,spec:{position:at(15)}}
],initiative:[20,10,5,1]});
const success=use(initial,{policy:'max'});
assert.equal(actor(success.state,'a').currentHP,0,'caster inside the 5-foot blast faints');
assert.equal(actor(success.state,'b').currentHP,0,'selected target faints');
assert.equal(actor(success.state,'c').currentHP,0,'an allied creature in the blast faints');
assert.equal(actor(success.state,'d').currentHP,200,'creatures outside the blast survive');
assert.equal(actor(success.state,'a').pokemon.learnedMoves[0].pp.remaining,2,'one PP is spent');
assert.equal(success.damage,undefined,'the effect is a direct faint, not damage');

const failed=use(initial,{faces:[19]});
assert.equal(actor(failed.state,'b').currentHP,200,'only a natural 20 triggers the explosion');
assert.equal(actor(failed.state,'a').pokemon.learnedMoves[0].pp.remaining,2,'a failed trigger still spends PP');

const resistant=create({a:{moves:['explosion'],level:1},b:{level:11},initiative:[20,1]});
const gated=use(resistant,{policy:'max'});
assert.equal(actor(gated.state,'b').currentHP,200,'a target at least ten levels higher causes automatic failure');
assert.equal(actor(gated.state,'a').pokemon.learnedMoves[0].pp.remaining,2);
assert.throws(()=>command(initial,{action:'attack',actorId:'a',targetId:'b',moveId:'explosion',areaPoint:at(10)},{policy:'max'}),/Explosion point must match/);

const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const aiState=create({a:{position:at(5)},b:{moves:['explosion'],position:at(20)},extra:[{id:'c',side:0,spec:{position:at(10)}}],initiative:[1,20,2]});
const decision=decideEnemy(aiState,require('../scripts/move-sandbox.cjs').registry,'b',{}, {minX:-30,maxX:40,minY:-30,maxY:40},'normal');
assert.equal(decision.kind,'attack');
assert.equal(decision.moveId,'explosion');
assert.ok(['a','c'].includes(decision.targetId));
assert.deepEqual(decision.areaPoint,actor(aiState,decision.targetId).position);
console.log('Explosion: natural 20 trigger, level gate, point radius, friendly fire, PP and direct faint behavior PASS');
