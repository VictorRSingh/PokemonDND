'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {knownHeldItemPrice}=require('../src/engine/core/shop-items.ts');
const {handbookHeldPrices}=require('../src/engine/core/handbook-held-prices.ts');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
assert.equal(Object.keys(handbookHeldPrices).length,51);
for(const [item,price] of [["Air Balloon",1000],["King's Rock",4000],["Life Orb",2000],["Leftovers",4400],["Light Ball",1400],["Exp Share",7500],["Griseous Orb",7000],["Sitrus Berry",800],["potion",200]])assert.equal(knownHeldItemPrice(item),price,item);
for(const item of ['flame-plate','douse-drive','memory-disc','constructor','toString','unknown-item'])assert.equal(knownHeldItemPrice(item),undefined,item);
for(const [item,damage] of [['air-balloon',10],['leftovers',44],['light-ball',14],['exp-share',75]]){
 const s=create({a:{species:'machop',moves:['fling'],heldItemId:item},b:{species:'machop'}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'fling'},{faces:[19],policy:'seeded'}).result;
 // Fighting-type target resists Dark; floor after type multiplier.
 assert.equal(get(r.state,'b').currentHP,200-Math.floor(damage/2),item);
 assert.equal(get(r.state,'a').pokemon.heldItemId,undefined,item);
 const miss=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'fling'},{faces:[1],policy:'seeded'}).result;
 assert.equal(get(miss.state,'b').currentHP,200,item);
 assert.equal(get(miss.state,'a').pokemon.heldItemId,undefined,item);
}
console.log('Fling: 51 priced held items, aliases, unpriced rejection, four exact damage cases and miss consumption PASS');
