'use strict';
const assert=require('node:assert/strict');
const {create,registry}=require('../scripts/move-sandbox.cjs');
const {readV2Snapshot}=require('../src/engine/core/v2/snapshot.ts');
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const bounds={minX:-30,maxX:60,minY:-30,maxY:30};

function decision(spec,difficulty='normal'){
 const state=create(spec);
 return {state,choice:decideEnemy(state,registry,'a',{},bounds,difficulty)};
}

// Save-based statuses must be valued as control effects, not weak untyped attacks.
const control=decision({a:{species:'pikachu',moves:['thunder-wave','tackle']},b:{species:'squirtle'}});
assert.equal(control.choice.kind,'attack');
assert.equal(control.choice.moveId,'thunder-wave');

// Healing becomes worthwhile before the user is near defeat, but not at full HP.
const injured=decision({a:{species:'chansey',moves:['recover','tackle'],hp:130,maxHP:200},b:{species:'squirtle'}});
assert.equal(injured.choice.moveId,'recover');
const healthy=decision({a:{species:'chansey',moves:['recover','tackle'],hp:200,maxHP:200},b:{species:'squirtle'}});
assert.notEqual(healthy.choice.moveId,'recover');

// Defensive moves are situational and should not be repeated while their effect is active.
const threatened=decision({a:{species:'geodude',moves:['iron-defense','tackle'],hp:100,maxHP:200},b:{species:'machop'}});
assert.equal(threatened.choice.moveId,'iron-defense');
const defended=decision({a:{species:'geodude',moves:['iron-defense','tackle'],hp:100,maxHP:200,modifiers:[{kind:'iron-defense',expiresRound:4}]},b:{species:'machop'}});
assert.notEqual(defended.choice.moveId,'iron-defense');

// AI decisions remain deterministic for the same encounter snapshot.
assert.deepEqual(decision({a:{species:'pikachu',moves:['thunder-wave','tackle']},b:{species:'squirtle'}}).choice,control.choice);

// Area selection chooses a point covering opponents, and a distant target prompts repositioning.
const area=decision({a:{moves:['hail'],position:{x:-30,y:0,elevation:0}},b:{position:{x:40,y:0,elevation:0}},extra:[{id:'c',side:1,spec:{position:{x:35,y:0,elevation:0}}}]});
assert.equal(area.choice.moveId,'hail');
assert.deepEqual(area.choice.areaPoint,area.state.combatants.find(p=>p.id==='b').position);
const distant=decision({a:{moves:['tackle'],position:{x:-30,y:0,elevation:0}},b:{position:{x:40,y:0,elevation:0}}});
assert.equal(distant.choice.kind,'move');

// No available action or bonus action must not produce an illegal attack.
const spent=readV2Snapshot({...control.state,turn:{...control.state.turn,resources:{...control.state.turn.resources,actionAvailable:false,bonusActionAvailable:false}}});
assert.equal(decideEnemy(spent,registry,'a',{},bounds,'normal').kind,'end');
console.log('Wild combat AI: status control, healing thresholds, defensive setup, effect reuse and deterministic choice PASS');
