const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const p=(s,id)=>s.combatants.find(c=>c.id===id);
const mod=(s,id,k)=>p(s,id).modifiers?.find(m=>m.kind===k);
const use=(s,moveId,faces)=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId},{faces});
const end=(s,actorId,faces=[])=>command(s,{action:'end-turn',actorId},{faces}).result.state;
const round=s=>end(end(s,'a'),'b');
const ready=(id,a={},b={})=>create({a:{species:'rattata',moves:[id,'tackle'],...a},b:{species:'rattata',...b}});
for(const [i,level] of [1,5,10,17].entries()){
 const dice=Array([1,2,3,4][i]).fill(2);
 const state=ready('petal-dance',{level},{ac:30});
 const first=use(state,'petal-dance',[1]).result.state;assert(mod(first,'a','petal-dance-ready'));
 const next=round(first),repeat=use(next,'petal-dance',dice);
 assert.equal(repeat.rolls.length,dice.length);assert.equal(p(repeat.result.state,'b').currentHP,200-dice.length*2);
 assert(!mod(repeat.result.state,'a','petal-dance-ready'));assert(mod(repeat.result.state,'a','petal-dance-confuse'));
 assert(!p(repeat.result.state,'a').volatile.some(m=>m.kind==='confused'));
 assert(p(end(repeat.result.state,'a'),'a').volatile.some(m=>m.kind==='confused'));
 assert.equal(p(repeat.result.state,'a').pokemon.learnedMoves[0].pp.remaining,p(state,'a').pokemon.learnedMoves[0].pp.remaining-2);
 const skipped=round(next);assert(!mod(skipped,'a','petal-dance-ready'));
 assert(!p(skipped,'a').volatile.some(m=>m.kind==='confused'));assert.equal(use(skipped,'petal-dance',[1]).rolls.length,1);
 const inf=ready('infestation',{level,scores:{con:14}});
 const bugDice=Array([1,1,1,2][i]).fill(2);
 let hit=use(inf,'infestation',[18,...bugDice,3]).result.state;
 assert.equal(p(hit,'b').currentHP,200-(bugDice.length*2+2));assert.equal(mod(hit,'b','infestation').amount,3);assert.equal(mod(hit,'b','infestation').damageBonus,2);
 // Save failure, successful save, failure: every target turn consumes one duration.
 hit=end(hit,'a',[1,...bugDice]);assert.equal(p(hit,'b').currentHP,200-2*(bugDice.length*2+2));assert.equal(mod(hit,'b','infestation').amount,2);
 hit=end(hit,'b');hit=end(hit,'a',[20]);assert.equal(mod(hit,'b','infestation').amount,1);
 hit=end(hit,'b');hit=end(hit,'a',[1,...bugDice]);assert.equal(p(hit,'b').currentHP,200-3*(bugDice.length*2+2));assert(!mod(hit,'b','infestation'));
 hit=end(hit,'b');hit=end(hit,'a');assert.equal(p(hit,'b').currentHP,200-3*(bugDice.length*2+2));
 assert(!mod(use(inf,'infestation',[1]).result.state,'b','infestation'));
}
const refresh=ready('infestation');let r=use(refresh,'infestation',[18,1,4]).result.state;
r=end(r,'a',[20]);r=end(r,'b');r=use(r,'infestation',[18,1,1]).result.state;assert.equal(mod(r,'b','infestation').amount,1);assert.equal(p(r,'b').modifiers.filter(m=>m.kind==='infestation').length,1);
r=end(r,'a',[20]);assert(!mod(r,'b','infestation'));
console.log('Petal Dance / Infestation: four level tiers, optional repeat, end-turn confusion, duration and recurring saves, refresh and deterministic replay PASS');
