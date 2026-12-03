const assert=require('node:assert/strict');
const {create,command,summary,registry}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
const attack=(s,id,faces)=>command(s,{action:'attack',actorId:'a',targetId:id==='ingrain'?'a':'b',moveId:id},{faces}).result.state;
const end=(s,id,faces=[])=>command(s,{action:'end-turn',actorId:id},{faces}).result.state;
for(const id of ['rollout','fury-cutter','ice-ball'])for(const [i,level] of [1,5,10,17].entries()){
 const r=compiledDirectMoves[id],[count]=r.dice[i].split('d').map(Number),max=id==='rollout'?16:8;
 let s=create({a:{moves:[{id,pp:15}],level},b:{maxHP:10000}});
 const mult=typeMultiplier(r.type,registry.getSpecies('squirtle')),stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,r.type);
 let n=1;
 for(let j=0;j<7;j++){
 const hp=summary(s).pokemon.b.hp;s=attack(s,id,[19,...Array(count*n).fill(2)]);
 assert.equal(hp-summary(s).pokemon.b.hp,Math.floor((count*n*2+stats.damageBonus)*mult),id+' '+level+' '+j);
 n=id==='rollout'&&n===max?1:Math.min(max,n*2);
 s=end(end(s,'a'),'b');
 }
 s=attack(s,id,[1]);assert(!s.combatants.find(c=>c.id==='a').modifiers?.some(m=>m.kind==='damage-chain'));s=end(end(s,'a'),'b');
 const hp=summary(s).pokemon.b.hp;s=attack(s,id,[19,...Array(count).fill(2)]);assert.equal(hp-summary(s).pokemon.b.hp,Math.floor((count*2+stats.damageBonus)*mult));
}
for(const [i,level] of [1,5,10,17].entries()){
 let s=create({a:{moves:[{id:'ingrain',pp:3}],level,hp:100}});s=attack(s,'ingrain',[]);assert.equal(summary(s).pokemon.a.speed,0);assert.equal(summary(s).pokemon.a.pp.ingrain,2);
 const n=[1,1,2,5][i];
 for(let j=1;j<=3;j++){
 s=end(s,'a',Array(n).fill(2));assert.equal(summary(s).pokemon.a.hp,100+j*n*2);
 s=end(s,'b');assert.equal(summary(s).pokemon.a.speed,j===3?20:0);
 }
 let f=create({a:{moves:[{id:'fire-spin',pp:3}],level}});const count=[1,1,2,5][i];
 const stats=getMoveStats(level,scores,registry.getMove('fire-spin').movePower,registry.getSpecies('exeggcute').types,'fire');
 f=attack(f,'fire-spin',[19,...Array(count).fill(2)]);assert.equal(summary(f).pokemon.a.pp['fire-spin'],2);assert.equal(summary(f).pokemon.b.hp,200-Math.floor((count*2+stats.damageBonus)/2));
 for(let j=1;j<=3;j++){const hp=summary(f).pokemon.b.hp;f=end(end(f,'a'),'b',[4]);assert.equal(summary(f).pokemon.b.hp,hp-2);assert.equal(f.combatants.find(c=>c.id==='a').modifiers?.find(m=>m.kind==='fire-spin')?.amount??0,3-j);}
 f=end(end(f,'a'),'b');assert.equal(f.combatants.find(c=>c.id==='a').modifiers?.find(m=>m.kind==='fire-spin'),undefined);
}
let s=create({a:{moves:['fire-spin']}});s=attack(s,'fire-spin',[19,4]);s=command(s,{action:'end-concentration',actorId:'a'}).result.state;const hp=summary(s).pokemon.b.hp;s=end(end(s,'a'),'b');assert.equal(summary(s).pokemon.b.hp,hp);
console.log('Recurring moves: 12 seven-turn chains, four level bands of Ingrain/Fire Spin, misses, cap/reset and cancellation PASS');
