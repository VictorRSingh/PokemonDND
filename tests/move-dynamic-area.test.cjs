'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {judgmentType,technoBlastType}=require('../src/engine/core/moves/mechanics/dynamic-typing.ts');
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const at=(x,y=0)=>({x,y,elevation:0});
const cast=(s,id,point,faces)=>command(s,{action:'attack',actorId:'a',targetId:'a',moveId:id,areaPoint:point},{faces}).result;
const plates={flame:'fire',splash:'water',zap:'electric',meadow:'grass',icicle:'ice',fist:'fighting',toxic:'poison',earth:'ground',sky:'flying',mind:'psychic',insect:'bug',stone:'rock',spooky:'ghost',draco:'dragon',dread:'dark',iron:'steel',pixie:'fairy'};
for(const [name,type] of Object.entries(plates))assert.equal(judgmentType(name+'-plate'),type);
assert.equal(judgmentType('constructor'),undefined);
for(const [name,type] of Object.entries({burn:'fire',chill:'ice',douse:'water',shock:'electric'})){
 assert.equal(technoBlastType(name+'-drive'),type);
 const s=create({a:{species:'machop',moves:['techno-blast'],heldItemId:name+'-drive'},b:{species:'machop',maxHP:500}});
 assert.match(cast(s,'techno-blast',at(5),[1,10,10,10]).message,new RegExp('damage type: '+type));
}
for(const [id,held,tiers,point] of [
 ['judgment','flame-plate',[[5,6],[4,10],[6,10],[8,12]],at(25)],
 ['techno-blast','burn-drive',[[3,10],[3,8],[4,10],[7,8]],at(25)]
]){
 for(const [i,level] of [1,5,10,17].entries()){
  const [n,d]=tiers[i],s=create({a:{species:'machop',level,moves:[id],heldItemId:held,position:at(-25)},b:{species:'machop',position:point,maxHP:500}});
  for(const face of [1,20]){
   const r=cast(s,id,point,[face,...Array(n).fill(d)]);
   assert.equal(get(r.state,'b').currentHP,500-(face===20?Math.floor(n*d/2):n*d));
   assert.equal(get(r.state,'a').currentHP,200);
   assert.equal(get(r.state,'a').pokemon.heldItemId,held);
   assert.equal(get(r.state,'a').pokemon.learnedMoves[0].pp.remaining,4);
   assert.equal(r.state.turn.resources.actionAvailable,false);
  }
 }
}
const noPlate=create({a:{moves:['judgment']}});
assert.throws(()=>cast(noPlate,'judgment',at(5),[]),/recognized held plate/);
assert.notEqual(decideEnemy(noPlate,registry,'a',{},{minX:-30,maxX:40,minY:-30,maxY:40},'hard').moveId,'judgment');
assert.equal(technoBlastType(), 'normal');
const line=create({a:{species:'machop',moves:['techno-blast']},b:{species:'machop',maxHP:500},extra:[{id:'c',side:1,spec:{position:at(10,5),maxHP:500}}],initiative:[20,2,1]});
const normal=cast(line,'techno-blast',at(5),[1,10,10,10]);
assert.match(normal.message,/damage type: normal/);
assert.equal(get(normal.state,'c').currentHP,500);
const immune=create({a:{species:'machop',moves:['judgment'],heldItemId:'earth-plate',position:at(-25)},b:{species:'pidgey',position:at(25),maxHP:500}});
assert.equal(get(cast(immune,'judgment',at(25),[1,6,6,6,6,6]).state,'b').currentHP,500);
console.log('Judgment and Techno Blast: plate/drive mapping, four tiers, saves, geometry, immunity, PP/action, invalid equipment and replay PASS');
