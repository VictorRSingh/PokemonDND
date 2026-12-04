'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {environmentStatusImmune,terrainMovePowerMultiplier}=require('../src/engine/core/environment.ts');
const {isGrounded}=require('../src/engine/core/grounding.ts');
const {applyNonvolatile,applyVolatile}=require('../src/engine/core/moves/mechanics.ts');

function cast(state,moveId){return command(state,{action:'attack',actorId:'a',targetId:'a',moveId}).result.state;}
function poke(state,id){return state.combatants.find(c=>c.id===id);}

let electric=create({rules:{terrain:true,battlefield:'grid'},a:{moves:[{id:'electric-terrain',pp:5}],position:{x:-30,y:0,elevation:0}},b:{position:{x:10,y:0,elevation:0},volatile:[{kind:'asleep',sourceId:'fixture',appliedRound:1,remainingRounds:3}]},extra:[
 {id:'c',side:0,spec:{species:'gastly',ability:'levitate',speed:{flying:0},position:{x:-20,y:0,elevation:0}}},
 {id:'d',side:0,spec:{position:{x:15,y:0,elevation:0},volatile:[{kind:'asleep',sourceId:'fixture',appliedRound:1,remainingRounds:3}]}},
 {id:'flier',side:1,spec:{speed:{flying:20},position:{x:5,y:0,elevation:0},volatile:[{kind:'asleep',sourceId:'fixture',appliedRound:1,remainingRounds:3}]}}
]});
electric=cast(electric,'electric-terrain');
assert.equal(electric.zones.length,1);
assert.equal(electric.zones[0].kind,'electric-terrain');
assert.equal(electric.zones[0].radius,40);
assert.equal(electric.zones[0].expiresRound,4);
assert.equal(electric.zones[0].concentration,false);
assert.equal(poke(electric,'b').volatile.some(v=>v.kind==='asleep'),false,'Electric Terrain wakes grounded sleeping creatures in the area');
assert.equal(poke(electric,'d').volatile.some(v=>v.kind==='asleep'),true,'creatures outside the radius are not woken');
assert.equal(isGrounded(electric,poke(electric,'c'),registry),false,'Levitate raises its user');
assert.equal(environmentStatusImmune(electric,poke(electric,'b'),'asleep',registry),true,'the area boundary is inclusive');
assert.equal(environmentStatusImmune(electric,poke(electric,'d'),'asleep',registry),false,'sleep immunity is local to the zone');
assert.equal(environmentStatusImmune(electric,poke(electric,'c'),'asleep',registry),false,'Levitate bypasses terrain effects');
assert.equal(terrainMovePowerMultiplier(electric,poke(electric,'b'),'electric',registry),2,'grounded users double the MOVE modifier for electric attacks');
assert.equal(terrainMovePowerMultiplier(electric,poke(electric,'b'),'water',registry),1,'other move types are unchanged');
assert.equal(terrainMovePowerMultiplier(electric,poke(electric,'b'),'electric',registry,-2),1,'optional doubling does not penalize a negative MOVE');
assert(poke(electric,'flier').volatile.some(v=>v.kind==='asleep'),'flying speed alone excludes a creature from the wake effect');
assert.equal(environmentStatusImmune(electric,poke(electric,'flier'),'asleep',registry),false);
const groundedFlier={...poke(electric,'flier'),modifiers:[{kind:'grounded',expiresRound:3}]};
assert.equal(environmentStatusImmune(electric,groundedFlier,'asleep',registry),true);
const suppressed={...poke(electric,'c'),modifiers:[{kind:'ability-suppression',expiresRound:9}]};
assert.equal(isGrounded(electric,suppressed,registry),true,'suppressed Levitate no longer raises its user');
assert.equal(environmentStatusImmune(electric,suppressed,'asleep',registry),true,'suppressed Levitate permits terrain effects');
let outside={...electric,combatants:electric.combatants.map(c=>c.id==='d'?{...c,position:{x:15,y:0,elevation:0}}:c)};
assert.equal(terrainMovePowerMultiplier(outside,poke(outside,'d'),'electric',registry),1);

let misty=create({rules:{terrain:true,battlefield:'grid'},a:{moves:[{id:'misty-terrain',pp:5}],position:{x:-30,y:0,elevation:0}},b:{position:{x:30,y:0,elevation:0}},extra:[
 {id:'c',side:0,spec:{species:'gastly',ability:'levitate',position:{x:-20,y:0,elevation:0}}},
 {id:'d',side:1,spec:{position:{x:35,y:0,elevation:0}}}
]});
misty=cast(misty,'misty-terrain');
assert.equal(misty.zones[0].kind,'misty-terrain');
assert.equal(misty.zones[0].radius,60);
assert.equal(environmentStatusImmune(misty,poke(misty,'b'),'poisoned',registry),true,'Misty Terrain blocks new grounded status conditions at the boundary');
assert.equal(environmentStatusImmune(misty,poke(misty,'b'),'confused',registry),true);
assert.equal(environmentStatusImmune(misty,poke(misty,'b'),'asleep',registry),true);
assert.equal(environmentStatusImmune(misty,poke(misty,'c'),'poisoned',registry),false,'Levitate bypasses Misty Terrain');
assert.equal(environmentStatusImmune(misty,poke(misty,'d'),'poisoned',registry),false,'Misty Terrain status protection is local to its radius');
assert.equal(applyNonvolatile(poke(misty,'b'),'poisoned','fixture',misty.turn.round,registry,misty).nonvolatile,undefined,'blocked nonvolatile statuses are not applied');
assert.equal(applyVolatile(poke(misty,'b'),'confused','fixture',misty.turn.round,misty,registry).volatile.some(v=>v.kind==='confused'),false,'blocked volatile statuses are not applied');
assert.equal(applyNonvolatile(poke(misty,'d'),'poisoned','fixture',misty.turn.round,registry,misty).nonvolatile?.kind,'poisoned','grounded creatures outside the area can still receive statuses');
let expired=misty;
for(let i=0;i<24&&expired.turn.round<4;i++)expired=command(expired,{action:'end-turn',actorId:expired.initiative[expired.turn.slotIndex].id},{policy:'min'}).result.state;
assert.equal(expired.turn.round,4);
assert.equal(environmentStatusImmune(expired,poke(expired,'b'),'poisoned',registry),false,'terrain protection expires after three rounds');

console.log('Electric Terrain and Misty Terrain: radius, grounded and Levitate interactions, sleep recovery/immunity, status prevention, MOVE bonus and expiry PASS');
