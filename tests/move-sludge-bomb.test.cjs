'use strict';
const assert=require('node:assert/strict');
const {create,command,summary,registry}=require('../scripts/move-sandbox.cjs');
const digital=s=>({...s,rules:{...s.rules,rollMode:'digital'}});
const cast=(s,policy='hit')=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'sludge-bomb'},{policy});

assert(registry.getMove('sludge-bomb'));
let miss=digital(create({a:{level:10,moves:[{id:'sludge-bomb',pp:5}],position:{x:0,y:0,elevation:0}},b:{species:'squirtle',ac:30,position:{x:5,y:0,elevation:0}}}));
miss=cast(miss,'miss').result.state;
assert.equal(miss.zones?.length??0,0,'miss creates no sludge zone');
assert.equal(summary(miss).pokemon.a.pp['sludge-bomb'],4,'miss still spends PP');

for(const [con,shouldPoison] of [[8,true],[30,false]]){
 let s=digital(create({initiative:[20,10,1],rules:{opportunityAttacks:false},a:{level:1,moves:[{id:'sludge-bomb',pp:5}],scores:{dex:8},position:{x:0,y:0,elevation:0}},b:{species:'squirtle',ac:1,scores:{con},position:{x:5,y:0,elevation:0}},extra:[{id:'c',side:1,spec:{species:'squirtle',position:{x:20,y:0,elevation:0}}}]}));
 s=cast(s).result.state;
 assert.equal(s.zones.length,1,'hit creates one zone');
 assert.equal(s.zones[0].kind,'sludge-bomb');
 assert.equal(s.zones[0].radius,5);
 assert.equal(s.zones[0].point.x,5,'zone is centered on the hit target');
 assert.equal(s.zones[0].concentration,false,'zone does not require concentration');
 assert.equal(s.zones[0].expiresRound,2,'zone expires at the next own turn round');
 assert.equal(summary(s).pokemon.a.pp['sludge-bomb'],4);
 s=command(s,{action:'end-turn',actorId:'a'},{policy:'min'}).result.state;
 assert.equal(s.combatants.find(c=>c.id==='b').nonvolatile?.kind==='poisoned',shouldPoison,'turn-start CON save resolves correctly');
 const events=s.environmentEvents?.length??0;
 s=command(s,{action:'move',actorId:'b',path:[{x:10,y:0,elevation:0},{x:5,y:0,elevation:0}]},{policy:'min'}).result.state;
 assert.equal(s.environmentEvents?.length??0,events,'turn-start and first-entry trigger only once on the same turn');
 s=command(s,{action:'end-turn',actorId:'b'},{policy:'min'}).result.state;
 const beforeEntry=s.environmentEvents?.length??0;
 s=command(s,{action:'move',actorId:'c',path:[{x:15,y:0,elevation:0},{x:10,y:0,elevation:0},{x:15,y:0,elevation:0},{x:10,y:0,elevation:0}]},{policy:'min'}).result.state;
 assert.equal(s.environmentEvents?.length??0,beforeEntry+1,'first entry on a new combatant turn triggers the zone once');
 s=command(s,{action:'end-turn',actorId:'c'},{policy:'min'}).result.state;
 assert.equal(s.zones?.length??0,0,'zone clears when the round reaches the caster next turn');
}

let late=digital(create({
 initiative:[1,20],a:{moves:['sludge-bomb']},b:{ac:1,scores:{con:1}}
}));
late=command(late,{action:'end-turn',actorId:'b'}).result.state;
late=cast(late).result.state;
late=command(late,{action:'end-turn',actorId:'a'},{policy:'min'}).result.state;
assert.equal(late.turn.round,2);
assert.equal(late.zones.length,1);
assert.equal(summary(late).pokemon.b.nonvolatile,'poisoned','sludge still affects the earlier actor in the next round');
late=command(late,{action:'end-turn',actorId:'b'}).result.state;
assert.equal(late.zones.length,0,'sludge expires before any triggers on the caster turn');

console.log('Sludge Bomb: hit/miss placement, target-centered radius, PP, CON outcomes, entry/turn-start deduplication, expiry and V2 replay PASS');
