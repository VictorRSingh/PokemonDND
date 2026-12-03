const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const at=(x,y=0)=>({x,y,elevation:0});
const current=s=>s.initiative[s.turn.slotIndex].combatantIds[0];
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const end=s=>command(s,{action:'end-turn',actorId:current(s)}).result.state;
const use=(state,moveId,faces,options={})=>command(state,{action:'attack',actorId:'a',targetId:moveId==='strength'?'b':'a',moveId,...options},{faces}).result.state;

const roar=create({
 a:{moves:['roar']},
 b:{position:at(10)},
 extra:[
  {id:'c',side:0,spec:{position:at(0,10)}},
  {id:'d',side:1,spec:{position:at(0,-15)}},
  {id:'e',side:1,spec:{position:at(-20)}}
 ],
 terrain:{'0,20':'wall','15,0':'difficult'},
 initiative:[20,1,2,3,4]
});
const frightened=use(roar,'roar',[1,1,20]);
assert.deepEqual(actor(frightened,'b').position,at(35));
assert.deepEqual(actor(frightened,'c').position,at(0,15));
assert.deepEqual(actor(frightened,'d').position,at(0,-15));
assert.deepEqual(actor(frightened,'e').position,at(-20));
assert.deepEqual(frightened.reactionAvailable,roar.reactionAvailable);
assert.deepEqual(frightened.turn.movementRemaining,roar.turn.movementRemaining);

for(const [level,count] of [[1,2],[5,2],[10,4],[17,6]]){
 const strength=create({a:{level,moves:['strength']}});
 const faces=[18,...Array(count).fill(2)];
 assert.deepEqual(actor(use(strength,'strength',faces),'b').position,at(10));
 assert.deepEqual(actor(use(strength,'strength',faces,{buffChoice:'no-push'}),'b').position,at(5));
 assert.deepEqual(actor(use(strength,'strength',[1]),'b').position,at(5));
}
const blocked=create({a:{moves:['strength']},terrain:{'10,0':'blocked'}});
assert.deepEqual(actor(use(blocked,'strength',[18,2,2]),'b').position,at(5));

const cannon=create({a:{moves:['hydro-cannon','howl','tackle']}});
const blast=use(cannon,'hydro-cannon',[1,2,2,2],{areaPoint:at(5)});
assert.deepEqual(actor(blast,'b').position,at(15));
assert(actor(blast,'b').modifiers.some(m=>m.kind==='prone'));
assert(actor(blast,'a').modifiers.some(m=>m.kind==='attack-recharge'));
let recharge=end(end(blast));
assert.equal(current(recharge),'a');
assert.throws(()=>use(recharge,'hydro-cannon',[],{areaPoint:at(5)}),/Recharging prevents attacks/);
recharge=use(recharge,'howl',[]);
const recovered=end(end(recharge));
assert(!actor(recovered,'a').modifiers.some(m=>m.kind==='attack-recharge'));
assert.equal(use(recovered,'hydro-cannon',[20,2,2,2],{areaPoint:at(5)}).turn.resources.actionAvailable,false);
console.log('Roar, Strength and Hydro Cannon: displacement, resistance, optional push, blocked routes, recharge and replay PASS');
