'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const at=(x,y=0)=>({x,y,elevation:0});
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const make=(move,level=1,x=-20,b={},extra={})=>create({a:{species:'machop',level,scores:{str:18},moves:[move],position:at(x),speed:{walking:50}},b:{species:'squirtle',position:at(5),...b},initiative:[20,1],...extra});
const walk=(s,path)=>command(s,{action:'move',actorId:'a',path,decline:true},{policy:'seeded'}).result.state;
const attack=(s,move,faces,targetId='b')=>command(s,{action:'attack',actorId:'a',targetId,moveId:move},{faces}).result;
const prone=(s,id='b')=>get(s,id).modifiers?.some(m=>m.kind==='prone')??false;
const approach=(s,id='b')=>get(s,'a').modifiers?.find(m=>m.kind==='horn-approach'&&m.targetId===id)?.amount??0;
const end=(s,id)=>command(s,{action:'end-turn',actorId:id},{policy:'seeded'}).result.state;
for(const [move,counts] of [['horn-attack',[1,2,5,4]],['megahorn',[2,3,4,7]]]){
 for(const [i,level] of [1,5,10,17].entries()){
  const s=make(move,level);
  const moved=walk(walk(s,[at(-15),at(-10)]),[at(-5),at(0)]);
  assert.equal(approach(moved),20);
  const dice=Array(counts[i]).fill(2);
  const fail=attack(moved,move,[19,...dice,1]);
  assert(prone(fail.state),move+' failed STR save');
  assert.equal(get(fail.state,'a').pokemon.learnedMoves[0].pp.remaining,(move==='horn-attack'?15:5)-1);
  const success=attack(moved,move,[19,...dice,20]);
  assert(!prone(success.state));
  const miss=attack(moved,move,[1,1]);
  assert.equal(get(miss.state,'b').currentHP,200);
  assert(prone(miss.state),'movement-conditioned save independent of hit');
  const stationary=attack(make(move,level,0),move,[19,...dice]);
  assert(!prone(stationary.state));
  const expired=end(end(moved,'a'),'b');
  assert.equal(approach(expired),0);
  assert(!prone(attack(expired,move,[19,...dice]).state));
 }
 const short=walk(make(move,1,-15),[at(-10),at(-5),at(0)]);
 assert.equal(approach(short),15);
 assert(!prone(attack(short,move,[19,...Array(counts[0]).fill(2)]).state));
 const retreat=walk(make(move,1,-10),[at(-15),at(-20),at(-15),at(-10),at(-5),at(0)]);
 assert.equal(approach(retreat),10);
 assert(!prone(attack(retreat,move,[19,...Array(counts[0]).fill(2)]).state));
 const multi=walk(make(move,1,-20,{}, {extra:[{id:'c',side:1,spec:{position:at(0,5)}}],initiative:[20,1,2]}),[at(-15),at(-10),at(-5),at(0)]);
 assert.equal(approach(multi),20);
 assert.equal(approach(multi,'c'),15);
 assert(!prone(attack(multi,move,[19,...Array(counts[0]).fill(2)],'c').state,'c'));
}
console.log('Horn Attack and Megahorn: four level tiers, actual approach, failed/successful STR saves, misses, retreat, target specificity, expiry PASS');
