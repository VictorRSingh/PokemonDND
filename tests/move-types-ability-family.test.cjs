const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {effectiveAbilityId}=require('../src/engine/core/effective-abilities.ts');

const get=(s,id)=>s.combatants.find(c=>c.id===id);
const use=(s,moveId,faces,level=1)=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId},{faces}).result.state;
const moves=['entrainment','role-play','skill-swap'];
const choices={
 entrainment:{a:'overgrow',b:'torrent',expectedA:'overgrow',expectedB:'overgrow'},
 'role-play':{a:'overgrow',b:'torrent',expectedA:'torrent',expectedB:'torrent'},
 'skill-swap':{a:'overgrow',b:'torrent',expectedA:'torrent',expectedB:'overgrow'},
};
for(const level of [1,5,10,17])for(const moveId of moves){
 const {a,b,expectedA,expectedB}=choices[moveId];
 let s=create({a:{species:'bulbasaur',ability:a,level,moves:[moveId]},b:{species:'squirtle',ability:b,level}});
 const succeeded=use(s,moveId,[20],level);
 assert.equal(effectiveAbilityId(get(succeeded,'a')),a,moveId+' success caster');
 assert.equal(effectiveAbilityId(get(succeeded,'b')),b,moveId+' success target');
 const failed=use(s,moveId,[1],level);
 assert.equal(effectiveAbilityId(get(failed,'a')),expectedA,moveId+' failure caster');
 assert.equal(effectiveAbilityId(get(failed,'b')),expectedB,moveId+' failure target');
 for(const id of ['a','b']){
  const effect=get(failed,id).modifiers?.find(m=>m.kind==='ability-shift');
  if(effect)assert.equal(effect.expiresRound,11,moveId+' 10-round duration');
 }
}
assert.equal(registry.getMove('entrainment').range,'60ft');
assert.equal(registry.getMove('role-play').range,'50ft');
assert.equal(registry.getMove('skill-swap').range,'50ft');
