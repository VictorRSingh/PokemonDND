'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const get=(s,id)=>s.combatants.find(p=>p.id===id);
const ready=(move,b,a={})=>command(create({a:{moves:[move],...a},b,initiative:[1,20]}),{action:'end-turn',actorId:'b'}).result.state;
const attack=(s,move,faces,extra={})=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:move,...extra},{faces,policy:'seeded'}).result;
const react=(s,id,moveId,faces)=>command(s,{action:'move-reaction',actorId:id,moveId},{faces,policy:'seeded'}).result;
const electric=ready('tackle',{species:'geodude',moves:['electrify'],scores:{str:30,dex:30}});
const ep=attack(electric,'tackle',[19]).state;
assert.deepEqual(ep.pendingMoveReaction.offer.moveIds,['electrify']);
const er=react(ep,'b','electrify',[1,6]);assert.equal(er.events.attackBreakdown.damageType,'electric');assert.equal(get(er.state,'b').currentHP,200);
assert.equal(get(er.state,'b').pokemon.learnedMoves[0].pp.remaining,4);assert.equal(er.state.reactionAvailable.b,false);
const ed=react(ep,'b',undefined,[6]);assert.ok(get(ed.state,'b').currentHP<200);
assert.equal(attack(ready('water-gun',{moves:['electrify']}),'water-gun',[19,6]).state.pendingMoveReaction,undefined);
for(const [level,count,sides] of [[1,2,8],[5,2,10],[10,3,10],[17,4,12]]){
 const s=ready('ember',{moves:['powder'],level});const p=attack(s,'ember',[]).state;assert.deepEqual(p.pendingMoveReaction.offer.moveIds,['powder']);
 const r=react(p,'b','powder',[...Array(count).fill(sides),19,6]);assert.ok(get(r.state,'a').currentHP<get(s,'a').currentHP);assert.match(r.message,/Powder dealt/);assert.equal(get(r.state,'b').pokemon.learnedMoves[0].pp.remaining,4);assert.equal(r.state.reactionAvailable.b,false);
}
assert.equal(attack(ready('water-gun',{moves:['powder']}),'water-gun',[19,6]).state.pendingMoveReaction,undefined);
const lethal=ready('ember',{moves:['powder'],scores:{con:30}},{hp:1});const lp=attack(lethal,'ember',[]).state;const lr=react(lp,'b','powder',[8,8]);assert.equal(get(lr.state,'a').currentHP,0);assert.equal(get(lr.state,'b').currentHP,200);assert.match(lr.message,/Powder interrupted/);
const wide=()=>{let s=create({a:{moves:['surf']},b:{moves:['wide-guard']},extra:[{id:'c',side:1,spec:{position:{x:10,y:0,elevation:0}}}],initiative:[12,20,1]});return command(s,{action:'end-turn',actorId:'b'}).result.state;};
const w=wide(),wp=attack(w,'surf',[],{targetId:'a',areaPoint:{x:5,y:0,elevation:0}}).state;
assert.equal(wp.pendingMoveReaction.offer.actorId,'b');assert.deepEqual(wp.pendingMoveReaction.offer.moveIds,['wide-guard']);
const wr=react(wp,'b','wide-guard',[1,1,6,6]),wd=react(wp,'b',undefined,[1,1,6,6]);
for(const id of ['b','c'])assert.equal(200-get(wr.state,id).currentHP,Math.floor((200-get(wd.state,id).currentHP)/2));
assert.equal(get(wr.state,'b').pokemon.learnedMoves[0].pp.remaining,2);assert.equal(wr.state.reactionAvailable.b,false);
console.log('Electrify, Powder and Wide Guard: type conversion, four damage tiers, activation interruption, area half damage, PP, reaction cost and replay PASS');
