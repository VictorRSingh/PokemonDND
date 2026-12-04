const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const run=(level)=>{
 const s=create({a:{moves:[{id:'fairy-lock',pp:5}],level,position:{x:-30,y:-30,elevation:0}},b:{position:{x:-10,y:-30,elevation:0}},extra:[{id:'c',side:1,spec:{position:{x:40,y:40,elevation:0}}}],rules:{battlefield:'grid'}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'fairy-lock'},{policy:'seeded'}).result.state;
 const lock=p=>(p.modifiers??[]).find(m=>m.kind==='switch-lock');
 assert(lock(r.combatants.find(p=>p.id==='a')));assert(lock(r.combatants.find(p=>p.id==='b')));assert.equal(lock(r.combatants.find(p=>p.id==='c')),undefined);
 assert.equal(lock(r.combatants.find(p=>p.id==='b')).sourceId,'a');
 assert.equal(lock(r.combatants.find(p=>p.id==='b')).moveId,'fairy-lock');
 assert.equal(lock(r.combatants.find(p=>p.id==='b')).expiresAtEnd,true);
};
for(const level of [1,5,10,17])run(level);
console.log('Fairy Lock: 40 ft area, in/out of radius, next-turn switch lock and all four levels PASS');



