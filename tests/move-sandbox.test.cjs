const assert=require('node:assert/strict');
const {create,command,run,batch,summary}=require('../scripts/move-sandbox.cjs');
const cases=[
 {name:'two-sided battle and real turns',a:{moves:[{id:'minimize',pp:3},{id:'tackle',pp:3}]},b:{moves:[{id:'tackle',pp:3}]},steps:[
  {command:{action:'attack',actorId:'a',moveId:'minimize'},faces:[],expect:{'state.pokemon.a.ac':12,'state.pokemon.a.pp.minimize':2,'state.turn.resources.actionAvailable':false}},
  {command:{action:'attack',actorId:'a',moveId:'tackle'},error:'Resource already spent',policy:'max'},
  {command:{action:'end-turn',actorId:'a'},faces:[],expect:{'state.turn.actor':'b'}},
  {command:{action:'attack',actorId:'b',moveId:'tackle'},faces:[1],expect:{'events.attackBreakdown.accuracy.hit':false,'state.pokemon.b.pp.tackle':2}},
  {command:{action:'end-turn',actorId:'b'},faces:[],expect:{'state.turn.actor':'a','state.round':2}},
  {command:{action:'end-concentration',actorId:'a'},faces:[],expect:{'state.pokemon.a.ac':10,'state.turn.resources.actionAvailable':true}},
  {command:{action:'attack',actorId:'a',moveId:'tackle'},faces:[19,3],expect:{'events.attackBreakdown.accuracy.hit':true,'state.pokemon.b.hp':197,'state.pokemon.a.pp.tackle':2}}
 ]},
 {name:'save and status',a:{moves:[{id:'hypnosis',pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:'hypnosis'},faces:[1],expect:{'state.pokemon.b.volatile':['asleep'],'state.pokemon.a.pp.hypnosis':2}}]},
 {name:'recoil',a:{moves:[{id:'brave-bird',pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:'brave-bird'},faces:[19,10,10],expect:{'events.attackBreakdown.recoilDamage':5,'state.pokemon.a.hp':195,'state.pokemon.b.hp':180}}]}
];
const result=batch(cases);assert.equal(result.failed,0,JSON.stringify(result.results.filter(r=>!r.pass)));
const s=create({a:{moves:['tackle']}}),before=JSON.stringify(s),cmd={action:'attack',actorId:'a',targetId:'b',moveId:'tackle'};
assert.throws(()=>command(s,cmd),/Dice input required/);assert.equal(JSON.stringify(s),before);
assert.throws(()=>command(s,cmd,{faces:[21]}),/Invalid physical die/);
const auto=command(s,cmd,{policy:'max'});assert(auto.result.events.attackBreakdown.accuracy.critical);assert.deepEqual(command(s,cmd,{policy:'max'}),auto);
assert.equal(summary(s).pokemon.b.hp,200);
assert.equal(batch([{name:'failure recorded',steps:[{command:{action:'attack',actorId:'b',moveId:'tackle'},policy:'max'}]}]).failed,1);
console.log('Internal combat sandbox PASS: two-sided battle, turns, PP, concentration, saves, recoil, strict/policy dice, rollback, replay and batch isolation');
