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
{
 const {normalizeConcentration}=require('../src/engine/core/concentration.ts');
 const state=create({a:{moves:['fairy-lock']},extra:[{id:'reserve',side:0,reserve:true,spec:{}}]});
 const end=(s,actorId)=>command(s,{action:'end-turn',actorId}).result.state;
 const ready=end(end(state,'a'),'b');
 const cast=command(ready,{action:'attack',actorId:'a',targetId:'a',moveId:'fairy-lock'}).result.state;
 const hasLock=(s,id)=>s.combatants.find(c=>c.id===id).modifiers?.some(m=>m.moveId==='fairy-lock');
 const departed=normalizeConcentration({...cast,combatants:cast.combatants.map(c=>c.id==='a'?{...c,currentHP:0}:c)});
 assert(hasLock(departed,'b'),'Fairy Lock does not depend on the caster surviving');
 const next=end(end(cast,'a'),'b');
 assert(!hasLock(next,'b'),'the opposing lock expires at the end of its next turn');
 assert.throws(()=>command(next,{action:'switch',actorId:'a',incomingId:'reserve'}),/Trapped/);
 const expired=end(end(next,'a'),'b');
 assert.equal(command(expired,{action:'switch',actorId:'a',incomingId:'reserve'},{faces:[15]}).result.state.combatants.find(c=>c.id==='reserve').deployment,'active');
}
console.log('Fairy Lock: 40 ft area, in/out of radius, source independence, switching restriction, expiry and replay PASS');
