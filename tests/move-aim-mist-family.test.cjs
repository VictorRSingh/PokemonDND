const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {concentrationRollDice}=require('../src/engine/core/concentration.ts');
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const use=(moveId,actorId='a',targetId='b')=>({action:'attack',actorId,targetId,moveId});
const end=(s,actorId)=>command(s,{action:'end-turn',actorId}).result.state;
const round=s=>end(end(s,'a'),'b');
const pp=(s,id,m)=>actor(s,id).pokemon.learnedMoves.find(x=>x.moveId===m).pp.remaining;
const has=(s,id,m)=>actor(s,id).modifiers?.some(x=>x.kind===m)===true;
const at=x=>({x,y:0,elevation:0});
for(const id of ['lock-on','mind-reader']){
 const s=create({a:{moves:[id,'tackle','quick-attack','seismic-toss','aerial-ace']},b:{ac:25,moves:['withdraw','lucky-chant']}});
 const armed=command(s,use(id,'a',id==='lock-on'?'b':'a')).result.state;
 assert.equal(pp(armed,'a',id),2);assert.equal(armed.turn.resources.actionAvailable,false);
 assert.equal(command(armed,use('quick-attack'),{faces:[1]}).result.events.attackBreakdown.accuracy.hit,false);
 assert(has(armed,'a',id));
 const next=round(armed);
 const hit=command(next,use('tackle'),{faces:[1,6]}).result;
 assert.equal(hit.events.attackBreakdown.accuracy.hit,true);
 assert.equal(hit.events.attackBreakdown.accuracy.critical,false);
 assert.equal(hit.events.attackBreakdown.damage.final,6);
 assert(!has(hit.state,'a',id));
 const second=command(hit.state,use('quick-attack'),{faces:[1]}).result;
 assert.equal(second.events.attackBreakdown.accuracy.hit,false);
 const pending=command(next,use('tackle'),{faces:[20]}).result.state;
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['lucky-chant']);
 const crit=command(pending,{action:'move-reaction',actorId:'b'},{faces:[6,6]}).result;
 assert.equal(crit.events.attackBreakdown.accuracy.critical,true);
 assert.equal(crit.events.attackBreakdown.damage.final,12);
 const native=command(next,use('aerial-ace'),{faces:[6]}).result.state;
 assert(has(native,'a',id));
 assert(!has(end(native,'a'),'a',id));
 assert(!has(round(next),'a',id));
}
const choice=create({a:{moves:['lock-on','tackle','quick-attack']},b:{ac:25},extra:[{id:'c',side:1,spec:{ac:25,position:{x:0,y:5,elevation:0}}}],initiative:[20,10,1]});
const ready=end(end(end(command(choice,use('lock-on')).result.state,'a'),'b'),'c');
const wrong=command(ready,use('quick-attack','a','c'),{faces:[1]}).result;
assert.equal(wrong.events.attackBreakdown.accuracy.hit,false);assert(has(wrong.state,'a','lock-on'));
assert.equal(command(wrong.state,use('tackle'),{faces:[1,6]}).result.events.attackBreakdown.accuracy.hit,true);
const fixed=create({a:{moves:['mind-reader','double-kick']},b:{ac:25}});
const fixedReady=round(command(fixed,use('mind-reader','a','a')).result.state);
const combo=command(fixedReady,use('double-kick'),{policy:'min'}).result;
assert.equal(combo.events.attackBreakdown.multiHit.strikes[0].accuracy.hit,true);
assert.equal(combo.events.attackBreakdown.multiHit.strikes[1].accuracy.hit,false);
for(const [level,sides] of [[1,4],[5,4],[10,6],[17,6]]){
 const s=create({a:{level,moves:['aromatic-mist']},b:{position:at(5),moves:['growl']},extra:[
 {id:'c',side:0,spec:{position:at(-5)}},{id:'d',side:0,spec:{position:at(-10)}}
 ],initiative:[20,15,10,5]});
 const cast=command(s,use('aromatic-mist','a','a')).result.state;
 assert.equal(pp(cast,'a','aromatic-mist'),4);
 for(const id of ['a','c'])assert.deepEqual(concentrationRollDice(actor(cast,id),'save',cast),[{label:'Aromatic Mist',sides}]);
 for(const id of ['b','d'])assert.deepEqual(concentrationRollDice(actor(cast,id),'save',cast),[]);
 assert.deepEqual(concentrationRollDice(actor(cast,'a'),'attack',cast),[]);
 const moved={...cast,combatants:cast.combatants.map(p=>p.id==='c'?{...p,position:at(-20)}:p)};
 assert.deepEqual(concentrationRollDice(actor(moved,'c'),'save',moved),[{label:'Aromatic Mist',sides}]);
 const attacked=command(end(cast,'a'),use('growl','b','a'),{faces:[7,sides]});
 assert.deepEqual(attacked.rolls.map(r=>r.value),[7,sides]);
 let expired=cast;
 for(let i=0;i<10;i++)for(const id of ['a','b','c','d'])expired=end(expired,id);
 assert(!has(expired,'a','aromatic-mist'));
 expired=end(end(expired,'a'),'b');
 assert(!has(expired,'c','aromatic-mist'));
}
console.log('Lock-On, Mind Reader and Aromatic Mist: next-turn timing, one roll, criticals, target binding, ally radius, scaling and replay PASS');
