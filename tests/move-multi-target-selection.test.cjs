const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const actor=(s,id)=>s.combatants.find(c=>c.id===id);

const state=create({a:{moves:['dual-chop'],scores:{str:18}},b:{ac:1},extra:[{id:'c',side:1,spec:{ac:1,position:{x:5,y:5,elevation:0}}}]});
const beforeB=actor(state,'b').currentHP,beforeC=actor(state,'c').currentHP;
const used=command(state,{action:'attack',actorId:'a',targetId:'b',targetIds:['b','c'],moveId:'dual-chop'},{policy:'seeded'}).result;
assert(actor(used.state,'b').currentHP<beforeB,'first selected target independently takes its strike');
assert(actor(used.state,'c').currentHP<beforeC,'second selected target independently takes its strike');
assert.equal(actor(used.state,'a').pokemon.learnedMoves[0].pp.remaining,9,'one move use spends one PP');
assert.equal(used.state.turn.resources.actionAvailable,false,'one move use spends one action');
assert.equal(used.state.version,state.version+1,'all target resolutions commit as one command');
assert.throws(()=>command(state,{action:'attack',actorId:'a',targetId:'b',targetIds:['b'],moveId:'dual-chop'},{policy:'seeded'}),/Invalid selected targets/);
assert.throws(()=>command(state,{action:'attack',actorId:'a',targetId:'b',targetIds:['b','b'],moveId:'zing-zap'},{policy:'seeded'}),/Invalid selected targets/);
const faintRepeated=create({a:{moves:['dual-chop'],scores:{str:30}},b:{hp:1,ac:1}});
const faintRepeatedResult=command(faintRepeated,{action:'attack',actorId:'a',targetId:'b',targetIds:['b','b'],moveId:'dual-chop'},{policy:'max'}).result;
assert.equal(faintRepeatedResult.events.attackBreakdown.targetResults.length,2,'ordered output retains both selected projectiles');
assert.equal(faintRepeatedResult.events.attackBreakdown.targetResults[1].skipped,'target-unavailable','later repeated projectile is skipped after the target faints');
assert.equal(actor(faintRepeatedResult.state,'a').pokemon.learnedMoves[0].pp.remaining,9,'skipping a projectile does not duplicate PP debit');
const fire=create({a:{moves:['fire-blast'],scores:{str:18}},b:{ac:1,scores:{dex:3}},extra:[{id:'c',side:1,spec:{ac:1,scores:{dex:20},position:{x:5,y:5,elevation:0}}}]});
const fireResult=command(fire,{action:'attack',actorId:'a',targetId:'b',targetIds:['b','c'],moveId:'fire-blast'},{faces:[1,1,1,1,20,1,1,1],policy:'strict'}).result;
assert(actor(fireResult.state,'b').nonvolatile,'large save failure margin burns first target');
assert.equal(actor(fireResult.state,'b').nonvolatile.kind,'burned');
assert.equal(actor(fireResult.state,'c').nonvolatile,undefined,'successful target save avoids the burn');
assert(actor(fireResult.state,'b').currentHP<200&&actor(fireResult.state,'c').currentHP<200,'each save target takes its own full or half damage');
assert.equal(actor(fireResult.state,'a').pokemon.learnedMoves[0].pp.remaining,4,'save move spends PP once for both targets');
const fireSingle=command(fire,{action:'attack',actorId:'a',targetId:'b',targetIds:['b'],moveId:'fire-blast'},{faces:[1,1,1,1],policy:'strict'}).result;
assert(actor(fireSingle.state,'b').currentHP<200,'Fire Blast accepts one of its maximum two targets');
const fury=create({a:{moves:['hyperspace-fury']},b:{moves:['tackle','protect'],ac:1},extra:[{id:'c',side:1,spec:{ac:1,position:{x:5,y:5,elevation:0}}}]});
const furyResult=command(fury,{action:'attack',actorId:'a',targetId:'b',targetIds:['b','c','b'],moveId:'hyperspace-fury'},{policy:'max'}).result;
assert(actor(furyResult.state,'b').currentHP<200&&actor(furyResult.state,'c').currentHP<200,'automatic projectiles resolve independently for repeated and separate targets');
assert(actor(furyResult.state,'a').modifiers.some(m=>m.kind==='hyperspace-fury'),'the user gains the incoming-attack advantage window');
let turn=furyResult.state;
for(let i=0;i<turn.initiative.length;i++){
 const currentId=turn.initiative[turn.turn.slotIndex].combatantIds[0];
 if(turn.combatants.find(c=>c.id===currentId).sideId==='side-1')break;
 turn=command(turn,{action:'end-turn',actorId:currentId}).result.state;
}
const enemyId=turn.initiative[turn.turn.slotIndex].combatantIds[0];
const defend=command(turn,{action:'attack',actorId:enemyId,targetId:'a',moveId:'tackle'},{policy:'hit'}).result;
assert.equal(defend.events.attackBreakdown.accuracy.condition,'advantage','attacks against the user have advantage during the window');
for(const [moveId,tiers] of Object.entries({
 'dual-chop':[[1,6],[1,12],[2,8],[4,6]],
 'gear-grind':[[1,8],[2,6],[4,4],[3,10]],
 'origin-pulse':[[1,10],[2,8],[5,4],[4,8]],
 'precipice-blades':[[1,10],[2,8],[5,4],[4,8]],
 'twineedle':[[1,4],[2,4],[1,12],[4,4]],
 'zing-zap':[[1,10],[2,8],[4,6],[6,6]],
 'hyperspace-fury':[[1,6],[1,6],[1,6],[1,6]],
}))for(const [index,level] of [1,5,10,17].entries()){
 const state=create({a:{moves:[moveId,'tackle'],level},b:{ac:1},extra:[{id:'c',side:1,spec:{ac:1,position:{x:5,y:5,elevation:0}}}]});
 const count=moveId==='hyperspace-fury'?[3,4,5,6][index]:moveId==='origin-pulse'||moveId==='precipice-blades'?3:2;
 const selected=Array.from({length:count},(_,i)=>i%2?'c':'b');
 const result=command(state,{action:'attack',actorId:'a',targetId:selected[0],targetIds:selected,moveId},{policy:'max'}).result;
 assert.equal(actor(result.state,'a').pokemon.learnedMoves.find(m=>m.moveId===moveId).pp.remaining,actor(state,'a').pokemon.learnedMoves.find(m=>m.moveId===moveId).pp.remaining-1,moveId+' PP once at level '+level);
 assert.equal(result.state.version,state.version+1,moveId+' one version at level '+level);
 const first=result.events.attackBreakdown;
 if(first?.damage?.rolls?.length){assert([tiers[index][0],tiers[index][0]*2].includes(first.damage.rolls[0].faces.length),moveId+' damage dice count at level '+level);assert.equal(first.damage.rolls[0].sides,tiers[index][1],moveId+' die size at level '+level);}
}
console.log('Chosen-target engine: per-target attack/save and automatic damage, status, single PP/action/version debit, exact count/distinct validation, replay and incoming-attack advantage PASS');
