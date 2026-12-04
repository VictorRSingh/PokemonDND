'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {berryType}=require('../src/engine/core/moves/mechanics/berry-types.ts');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const item=(s,id)=>get(s,id).pokemon.heldItemId;
const pp=(s,id)=>get(s,id).pokemon.learnedMoves[0].pp.remaining;
const cast=(s,move,faces=[],extra={},policy='strict')=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:move,...extra},{faces,policy}).result;
const at=(x,y=0)=>({x,y,elevation:0});
const gift=(berry,level=1)=>create({a:{species:'machop',moves:['natural-gift'],heldItemId:berry,level},b:{maxHP:500}});
const groups={normal:['chilan'],fire:['cherri','cheri','occa'],water:['chesto','passho'],electric:['pecha','waccan'],grass:['rawst','rindo'],ice:['aspear','yache'],fighting:['leppa','chople'],poison:['oran','kebia'],flying:['lum','coba'],psychic:['sitrus','payapa'],bug:['tanga'],rock:['charti'],ghost:['kasib'],dragon:['haban'],dark:['colbur'],steel:['babiri','razz'],fairy:['roseli']};
for(const [type,names] of Object.entries(groups))for(const name of names){
 const berry=name+'-berry',s=gift(berry);assert.equal(berryType(berry),type);const r=cast(s,'natural-gift',[19,12]);assert.equal(r.events.attackBreakdown.damageType,type);assert.equal(item(r.state,'a'),berry);assert.equal(pp(r.state,'a'),9);
}
assert.throws(()=>cast(gift('fixture-item'),'natural-gift'),/known held berry/);
assert.throws(()=>cast(gift(undefined),'natural-gift'),/known held berry/);
for(const [level,count,sides] of [[1,1,12],[5,2,8],[10,2,12],[17,6,6]]){
 const s=gift('chilan-berry',level),r=cast(s,'natural-gift',[19,...Array(count).fill(sides)]);assert.equal(r.events.attackBreakdown.damage.final,count*sides);
}
for(const [level,count,sides] of [[1,1,10],[5,2,8],[10,5,4],[17,4,8]]){
 for(const held of ['oran-berry','fixture-item',undefined]){
 const s=create({a:{species:'machop',moves:['incinerate'],level},b:{species:'machop',heldItemId:held,maxHP:500}});
 const r=cast(s,'incinerate',[19,...Array(count).fill(sides)]);assert.equal(r.events.attackBreakdown.damage.final,count*sides);assert.equal(item(r.state,'b'),held==='oran-berry'?undefined:held);assert.equal(item(cast(s,'incinerate',[1]).state,'b'),held);assert.equal(pp(r.state,'a'),9);}
}
for(const [level,count,sides] of [[1,2,10],[5,3,8],[10,4,10],[17,7,8]]){
 const s=create({a:{species:'machop',moves:['belch'],level,heldItemId:'oran-berry'},b:{species:'machop',maxHP:500}});
 const dice=Array(count).fill(sides);
 const fail=cast(s,'belch',[1,...dice]);assert.equal(get(fail.state,'b').currentHP,500-count*sides);assert.equal(item(fail.state,'a'),'oran-berry');
 const success=cast(s,'belch',[20,...dice]);assert.equal(get(success.state,'b').currentHP,500-Math.floor(count*sides/2));
 const forced=cast(s,'belch',dice,{buffChoice:'consume-berry'});assert.equal(get(forced.state,'b').currentHP,500-count*sides);assert.equal(item(forced.state,'a'),undefined);assert.equal(pp(forced.state,'a'),4);
}
assert.throws(()=>cast(create({a:{moves:['belch']}}),'belch',[],{buffChoice:'consume-berry'}),/held berry/);
for(const [level,count,sides] of [[1,2,6],[5,2,8],[10,4,6],[17,6,6]]){
 const s=create({a:{species:'machop',moves:['super-fang'],level},b:{species:'machop',hp:499,maxHP:500}});
 const normal=cast(s,'super-fang',[20,...Array(count*2).fill(sides)]);assert.equal(normal.events.attackBreakdown.damage.final,count*2*sides);
 const half=cast(s,'super-fang',[20],{buffChoice:'half-hp'});assert.equal(get(half.state,'b').currentHP,499-level*5);
 const regular=cast(s,'super-fang',[19,...Array(count).fill(sides)],{buffChoice:'half-hp'});assert.equal(regular.events.attackBreakdown.damage.final,count*sides);
}
const low=create({a:{species:'machop',moves:['super-fang'],level:17},b:{hp:11}});
assert.equal(get(cast(low,'super-fang',[20],{buffChoice:'half-hp'}).state,'b').currentHP,6);
const ghost=create({a:{species:'machop',moves:['super-fang'],level:17},b:{species:'gastly',hp:99}});
assert.equal(get(cast(ghost,'super-fang',[20],{buffChoice:'half-hp'}).state,'b').currentHP,99);
function bestow(held='fixture-item',receiver){return create({a:{moves:['bestow'],heldItemId:held},extra:[{id:'c',side:0,spec:{position:at(-5),heldItemId:receiver}}],initiative:[20,2,1]});}
const s=bestow(),r=cast(s,'bestow',[],{targetId:'c'});
assert.equal(item(r.state,'a'),undefined);assert.equal(item(r.state,'c'),'fixture-item');assert.equal(pp(r.state,'a'),2);assert.equal(r.state.turn.resources.bonusActionAvailable,false);assert.equal(r.state.turn.resources.actionAvailable,true);
assert.throws(()=>cast(s,'bestow'),/eligible target|Invalid move target/);
assert.throws(()=>cast(bestow('fixture-item','other-item'),'bestow',[],{targetId:'c'}),/eligible target|Invalid move target/);
assert.throws(()=>cast(bestow(null),'bestow',[],{targetId:'c'}),/eligible target|Invalid move target/);
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const {registry}=require('../scripts/move-sandbox.cjs');
const bounds={minX:-30,maxX:40,minY:-30,maxY:40};
const withBerry=gift('pecha-berry');
assert.equal(decideEnemy(withBerry,registry,'a',{},bounds,'hard').moveId,'natural-gift');
assert.notEqual(decideEnemy(gift(undefined),registry,'a',{},bounds,'hard').moveId,'natural-gift');
assert.equal(decideEnemy(s,registry,'a',{},bounds,'hard').moveId,'bestow');
assert.match(cast(create({a:{moves:['belch'],heldItemId:'oran-berry'}}),'belch',[10,10],{buffChoice:'consume-berry'}).message,/forced failed CON save/);
console.log('Five item/critical moves: complete berry type table, all four damage tiers, optional berry consumption and critical damage, immunity, hit/miss, ally item transfer and PP/replay PASS');
