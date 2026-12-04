const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const at=x=>({x,y:0,elevation:0});
const active=(state,id)=>state.combatants.find(c=>c.id===id);
const affected={modifiers:[{kind:'bulk-up-ac',expiresRound:10},{kind:'barrier',sourceId:'a',expiresRound:10},{kind:'grapple',sourceId:'a',moveId:'bind',expiresRound:10}],volatile:[{kind:'confused',sourceId:'a',appliedRound:1,remainingRounds:2}],nonvolatile:{kind:'poisoned',sourceId:'a',appliedRound:1}};
const initial=create({a:{moves:['haze'],...affected},b:{...affected},extra:[
 {id:'c',side:1,spec:{...affected,modifiers:affected.modifiers.filter(m=>m.kind!=='grapple'),position:at(10)}},
 {id:'d',side:1,spec:{...affected,position:at(40)}}
],initiative:[20,10,5,1]});
const result=command(initial,{action:'attack',actorId:'a',targetId:'a',moveId:'haze'},{policy:'max'}).result;
for(const id of ['a','b','c']){
 const p=active(result.state,id);
 assert.deepEqual(p.modifiers.map(m=>m.kind),id==='c'?[]:['grapple'],id+' unrelated effects remain while stats and shields clear');
 assert.equal(p.volatile.length,0,id+' volatile conditions cleared');
 assert.equal(p.nonvolatile,undefined,id+' nonvolatile condition cleared');
}
assert.equal(active(result.state,'d').modifiers.length,2,'creatures outside 30 feet are unaffected');
assert.equal(active(result.state,'a').pokemon.learnedMoves[0].pp.remaining,14,'one PP is spent');
console.log('Haze clears stat modifiers, conditions and shields from all creatures in its 30-foot circle, including caster, while leaving distant creatures unchanged.');
