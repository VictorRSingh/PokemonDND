'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {smokeContains,smokeObscures,activeSmokeWalls}=require('../src/engine/core/smoke-wall.ts');
const {statusDisadvantages}=require('../src/engine/core/status-rules.ts');
const {readV2Snapshot}=require('../src/engine/core/v2/snapshot.ts');
const at=(x,y=0,elevation=0)=>({x,y,elevation});
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const blind=p=>p.modifiers?.some(m=>m.kind==='flash-blind'&&m.moveId==='smokescreen')??false;
const cast=(s,faces,extra={},options={})=>command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'smokescreen',areaPoint:at(5),buffChoice:'east',...extra},{faces,...options}).result.state;
const s=create({a:{species:'machop',moves:['smokescreen'],position:at(5,-5)},b:{species:'machop',position:at(5)},extra:[{id:'c',side:1,spec:{species:'machop',moves:['water-gun'],position:at(5,5)}}],initiative:[20,12,1]});
const m=cast(s,[1]);
const z=activeSmokeWalls(m)[0];
assert.equal(z.direction,'east');assert.equal(z.radius,60);
assert.equal(blind(get(m,'b')),true);assert.equal(blind(get(m,'a')),false);assert.equal(blind(get(m,'c')),false);
assert.ok(statusDisadvantages(get(m,'b'),'attack').includes('Blinded'));
assert.equal(smokeContains(z,at(5)),true);assert.equal(smokeContains(z,at(65)),true);assert.equal(smokeContains(z,at(70)),false);assert.equal(smokeContains(z,at(10,5)),false);assert.equal(smokeContains(z,at(10,0,5)),false);
assert.equal(smokeObscures(m,at(10,-5),at(10,5)),true);assert.equal(smokeObscures(m,at(10,-5),at(20,-5)),false);assert.equal(smokeObscures(m,at(0,-5),at(0,5)),false);
assert.equal(get(m,'a').pokemon.learnedMoves[0].pp.remaining,9);
assert.equal(m.turn.resources.actionAvailable,false);
assert.equal(blind(get(cast(s,[20]),'b')),false);
const recovered=command(m,{action:'end-turn',actorId:'a'},{faces:[20]}).result.state;
assert.equal(blind(get(recovered,'b')),false);
const failed=command(m,{action:'end-turn',actorId:'a'},{faces:[1]}).result.state;
assert.equal(blind(get(failed,'b')),true);
const cancelled=command(m,{action:'end-concentration',actorId:'a'},{policy:'seeded'}).result.state;
assert.equal(activeSmokeWalls(cancelled).length,0);assert.equal(blind(get(cancelled,'b')),false);
const cTurn=command(recovered,{action:'end-turn',actorId:'b'},{policy:'seeded'}).result.state;
const attack=command(cTurn,{action:'attack',actorId:'c',targetId:'a',moveId:'water-gun'},{faces:[19,18,6],policy:'seeded'}).result;
assert.equal(attack.events.attackBreakdown.accuracy.condition,'disadvantage');
assert.throws(()=>cast(s,[],{areaPoint:at(40,40)}),/legal area point/);
assert.throws(()=>cast(s,[],{buffChoice:'invalid'}),/valid Smokescreen direction/);
assert.throws(()=>readV2Snapshot({...m,zones:[{...z,direction:'invalid'}]}),/Invalid Smokescreen zone/);

const lateCaster=create({a:{species:'machop',moves:['smokescreen'],position:at(5,-5)},b:{species:'machop',position:at(5)},initiative:[1,20]});
const casterTurn=command(lateCaster,{action:'end-turn',actorId:'b'}).result.state;
let lasting=cast(casterTurn,[1]);
for(let round=2;round<=11;round++){
 lasting=command(lasting,{action:'end-turn',actorId:'a'},{faces:[1]}).result.state;
 assert.equal(lasting.turn.round,round);
 assert.equal(activeSmokeWalls(lasting).length,1);
 assert.equal(blind(get(lasting,'b')),true);
 lasting=command(lasting,{action:'end-turn',actorId:'b'}).result.state;
}
assert.equal(activeSmokeWalls(lasting).length,0);
assert.equal(blind(get(lasting,'b')),false);
assert.equal(lasting.zones.length,0);
for(const [direction,[dx,dy]] of Object.entries({north:[0,-1],northeast:[1,-1],east:[1,0],southeast:[1,1],south:[0,1],southwest:[-1,1],west:[-1,0],northwest:[-1,-1]})){
 const directed=cast(s,undefined,{buffChoice:direction},{policy:'seeded'});
 const wall=activeSmokeWalls(directed)[0];
 assert.equal(wall.direction,direction,'Smokescreen accepts selected direction '+direction);
 assert.equal(smokeContains(wall,at(5+dx*10,dy*10)),true,'selected wall extends in '+direction);
}
console.log('Smokescreen: wall geometry, initial and recovery saves, ranged disadvantage, cancellation, caster-relative expiry, PP/action, validation and replay PASS');
