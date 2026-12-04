const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const input={action:'attack',actorId:'a',targetId:'b',moveId:'darkest-lariat'};
const buffed=create({a:{moves:['darkest-lariat'],scores:{str:10,dex:10}},b:{ac:10,modifiers:[{kind:'bulk-up-ac',expiresRound:10}]},initiative:[20,1]});
const ignored=command(buffed,input,{faces:[8,6,6]});
assert.equal(ignored.result.events.attackBreakdown.accuracy.hit,true,'positive AC stage is ignored');
assert.equal(ignored.result.events.attackBreakdown.damage.final,12,'damage includes the level-one 2d6 dice');
assert.equal(ignored.result.state.combatants.find(p=>p.id==='b').modifiers[0].kind,'bulk-up-ac','the move does not remove the target buff');

const penalized=create({a:{moves:['darkest-lariat'],scores:{str:10,dex:10}},b:{ac:10,modifiers:[{kind:'acid-spray',amount:1,expiresRound:10}]},initiative:[20,1]});
const retained=command(penalized,input,{faces:[8,6,6]});
assert.equal(retained.result.events.attackBreakdown.accuracy.ac,9,'negative AC changes still apply');

console.log('Darkest Lariat ignores positive AC changes for its attack and preserves the target state.');
