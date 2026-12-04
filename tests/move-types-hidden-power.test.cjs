const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {resolveHiddenPowerType}=require('../src/engine/core/moves/MoveManager.ts');
const types=['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
for(let n=1;n<=18;n++)assert.equal(resolveHiddenPowerType({nextInt:()=>n}),types[n-1]);
for(const rolls of [[19,18],[20,1]]){let index=0;assert.equal(resolveHiddenPowerType({nextInt:(min,max)=>{assert.equal(min,1);assert.equal(max,20);return rolls[index++];}}),types[rolls[1]-1]);}
function use(seed){const state=create({seed,initiative:[20,1],a:{species:'bulbasaur',level:10,moves:['hidden-power']},b:{species:'snorlax'}});return command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'hidden-power'},{policy:'hit'}).result;}
const first=use(711),replay=use(711);
assert(types.includes(first.events.attackBreakdown.damageType),'Resolved random type is recorded with attack evidence');
assert.deepEqual(first,replay,'Hidden Power type and damage replay deterministically');
assert.equal(first.events.attackBreakdown.damage.rolls[0].sides,4,'Level 10 damage dice use d4s');
assert.equal(first.events.attackBreakdown.damage.rolls[0].faces.length,first.events.attackBreakdown.accuracy.critical?10:5,'Level 10 uses five damage dice, doubled on a critical hit');
