'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {compiledReactionMoves}=require('../src/engine/core/compiled-reaction-moves.ts');
const get=(s,id)=>s.combatants.find(p=>p.id===id);
const ready=(move,level=1,a={},c={})=>command(create({a:{moves:['tackle'],...a},b:{moves:[move],level,scores:{str:30,dex:30,con:30}},extra:[{id:'c',side:0,reserve:true,spec:{species:'machop',moves:['tackle'],...c}}],initiative:[1,20]}),{action:'end-turn',actorId:'b'}).result.state;
const sw=(s)=>command(s,{action:'switch',actorId:'a',incomingId:'c'},{policy:'seeded'}).result;
const react=(s,moveId,faces=[])=>command(s,{action:'move-reaction',actorId:'b',moveId},{faces,policy:'seeded'}).result;
const block=ready('block'),bp=sw(block).state;assert.deepEqual(bp.pendingMoveReaction.offer.moveIds,['block']);
const blocked=react(bp,'block');assert.equal(get(blocked.state,'a').deployment,'active');assert.equal(get(blocked.state,'c').deployment,'recalled');assert.equal(blocked.state.turn.resources.actionAvailable,false);assert.equal(get(blocked.state,'b').pokemon.learnedMoves[0].pp.remaining,2);assert.match(blocked.message,/Switch interrupted/);
const declined=react(bp,undefined);assert.equal(get(declined.state,'c').deployment,'active');
for(const [move,tiers] of [['pursuit',[[1,6],[1,12],[2,8],[4,6]]],['spikes',[[1,6],[1,10],[2,8],[5,4]]],['stealth-rock',[[1,8],[1,12],[2,8],[4,6]]]]){
 for(const [i,level] of [1,5,10,17].entries()){
  const s=ready(move,level),p=sw(s).state;assert.deepEqual(p.pendingMoveReaction.offer.moveIds,[move]);
  const [count,sides]=tiers[i],r=react(p,move,[19,...Array(count).fill(sides)]);
  const target=move==='pursuit'?'a':'c';assert.ok(get(r.state,target).currentHP<get(s,target).currentHP,move+' damaged correct target');assert.equal(get(r.state,'c').deployment,'active');assert.equal(get(r.state,'b').pokemon.learnedMoves[0].pp.remaining,get(s,'b').pokemon.learnedMoves[0].pp.remaining-1);assert.equal(r.state.reactionAvailable.b,r.state.initiative[r.state.turn?.slotIndex]?.id==='b');
 }
 const s=ready(move),p=sw(s).state,r=react(p,move,[1]);assert.equal(get(r.state,move==='pursuit'?'a':'c').currentHP,200);
}
const lethal=ready('pursuit',1,{hp:1}),lp=sw(lethal).state,lr=react(lp,'pursuit',[19,6]);assert.equal(get(lr.state,'a').currentHP,0);assert.equal(get(lr.state,'c').deployment,'recalled');assert.ok(lr.state.pendingReplacements.includes('a'));
const web=ready('sticky-web'),wp=sw(web).state,wr=react(wp,'sticky-web',[19]);assert.ok(get(wr.state,'c').modifiers.some(m=>m.kind==='restrain'&&m.moveId==='sticky-web'&&m.dc>0));
const {normalizeConcentration}=require('../src/engine/core/concentration.ts');
const sourceGone=normalizeConcentration({...wr.state,combatants:wr.state.combatants.map(p=>p.id==='b'?{...p,deployment:'recalled',position:undefined}:p)},wr.state);
assert(get(sourceGone,'c').modifiers.some(m=>m.moveId==='sticky-web'),'The web remains after its caster leaves');
const endWebTurn=face=>command(wr.state,{action:'end-turn',actorId:'b'},{faces:[face]}).result.state;
assert(get(endWebTurn(1),'c').modifiers.some(m=>m.moveId==='sticky-web'),'Failed STR save keeps the web');
assert(!get(endWebTurn(20),'c').modifiers.some(m=>m.moveId==='sticky-web'),'Successful STR save at turn start clears the web');
const poison=ready('toxic-spikes'),pp=sw(poison).state,pr=react(pp,'toxic-spikes',[1]);assert.equal(get(pr.state,'c').nonvolatile.kind,'poisoned');assert.equal(get(react(pp,'toxic-spikes',[20]).state,'c').nonvolatile,undefined);
for(const [move,range] of [['spikes',80],['toxic-spikes',50]]){
 const source=require('../public/data/move_list.json').find(x=>x.name.toLowerCase()===move.replace('-',' ').replace(/\b\w/g,c=>c.toUpperCase()).toLowerCase());
 assert.equal(source.range,range+'ft');assert.equal(compiledReactionMoves[move].range,range,move+' compiled source range');
}
console.log('Switch reactions: six moves, twelve tiered damage cases, misses, blocked/lethal departure, entry restraint/status, PP and deterministic replay PASS');
