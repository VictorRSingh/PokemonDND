const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
for(const moveId of ['healing-wish','lunar-dance'])for(const level of [1,5,10,17]){
 const s=create({a:{moves:[{id:moveId,pp:5}],hp:60,maxHP:200,level},b:{species:'squirtle'},extra:[{id:'c',side:0,reserve:true,spec:{hp:40,maxHP:200,nonvolatile:{kind:'burned',appliedRound:1},volatile:[{kind:'asleep',appliedRound:1,remainingRounds:2}]}}]});
 const spent=command(s,{action:'attack',actorId:'a',targetId:'a',moveId},{policy:'seeded'}).result.state;
 assert.equal(spent.combatants.find(p=>p.id==='a').currentHP,0);
 const released=command(spent,{action:'replace-fainted',outgoingId:'a',incomingId:'c'},{policy:'seeded'}).result.state;
 const incoming=released.combatants.find(p=>p.id==='c');
 assert.equal(incoming.currentHP,moveId==='lunar-dance'?200:100);
 assert.equal(incoming.nonvolatile,undefined);assert.equal(incoming.volatile.length,0);
 assert.equal((released.combatants.find(p=>p.id==='a').modifiers??[]).some(m=>m.kind===moveId),false);
}
console.log('Healing Wish and Lunar Dance: fainting, next ally release, recovery, status cure, one-shot cleanup and four levels PASS');
