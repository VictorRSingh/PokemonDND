'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const get=(s,id)=>s.combatants.find(p=>p.id===id);
const image=s=>get(s,'a').modifiers?.some(m=>m.kind==='double-team')??false;
const make=(moves=['tackle'],species='machop')=>create({a:{species:'machop',moves:['double-team']},b:{species,moves}});
const cast=s=>command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'double-team'},{faces:[]}).result.state;
const end=s=>command(s,{action:'end-turn',actorId:s.initiative[s.turn.slotIndex].id},{policy:'seeded'}).result.state;
const attack=(s,move,faces,extra={})=>command(s,{action:'attack',actorId:'b',targetId:'a',moveId:move,...extra},{faces,policy:'strict'}).result;
const g=cast(make());assert.ok(image(g));assert.equal(get(g,'a').pokemon.learnedMoves[0].pp.remaining,2);assert.equal(g.turn.resources.actionAvailable,true);assert.equal(g.turn.resources.bonusActionAvailable,false);
for(const face of [3,4]){const r=attack(end(g),'tackle',[face]);assert.equal(get(r.state,'a').currentHP,200);assert.equal(image(r.state),false);assert.match(r.message,/Double Team absorbed/);assert.equal(get(r.state,'b').pokemon.learnedMoves[0].pp.remaining, get(g,'b').pokemon.learnedMoves[0].pp.remaining-1);}
for(const face of [1,2]){const r=attack(end(g),'tackle',[face,19,6,20]);assert.equal(get(r.state,'a').currentHP,194);assert.ok(image(r.state));}
const trueSight=attack(end(cast(make(['tackle'],'abra'))),'tackle',[19,6,20]);assert.equal(get(trueSight.state,'a').currentHP,194);assert.ok(image(trueSight.state));
const area=attack(end(cast(make(['ice-beam']))),'ice-beam',[4],{targetId:'b',areaPoint:{x:0,y:0,elevation:0}});assert.equal(get(area.state,'a').currentHP,200);assert.equal(image(area.state),false);
const wide=command(end(cast(make(['earthquake']))),{action:'attack',actorId:'b',targetId:'b',moveId:'earthquake'},{faces:[],policy:'max'});assert.ok(!wide.rolls.some(r=>r.label.includes('Duplicate interception')));
const status=attack(end(cast(make(['hypnosis']))),'hypnosis',[20]);assert.ok(image(status.state));
const cancel=command(g,{action:'end-concentration',actorId:'a'},{faces:[]}).result.state;assert.equal(image(cancel),false);
let expired=g;while(expired.round<11)expired=end(expired);assert.equal(image(expired),false);
console.log('Double Team: d4 branches, direct and narrow area interception, wide/status exclusion, Truesight, concentration cancellation/expiry, PP and replay PASS');
