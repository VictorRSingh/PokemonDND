// Run against a source checkout, using the same fixtures before and after a refactor.
// Never accesses a saved encounter or database.
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
if(process.argv[2]==='--compare'){
 const before=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),after=JSON.parse(fs.readFileSync(process.argv[4],'utf8'));
 assert.deepEqual(after.ids,before.ids,'Move registry order/coverage changed');
 assert.deepEqual(Object.keys(after.hashes),Object.keys(before.hashes),'Scenario coverage changed');
 const diffs=Object.keys(before.hashes).filter(k=>before.hashes[k]!==after.hashes[k]);
 console.log(JSON.stringify({registeredMoves:before.ids.length,cases:Object.keys(before.hashes).length,mismatches:diffs},null,2));
 assert.equal(diffs.length,0,'Behavior changed');process.exit(0);
}
if(!process.argv[2])throw Error('Usage: node scripts/capture-move-parity.cjs <output.json> | --compare <before.json> <after.json>');
const {create,command,registry}=require(path.join(root,'scripts/move-sandbox.cjs'));
const {supportedBattleMoves,battleMoveRange,battleMoveTiming,moveBlockedByRecharge}=require(path.join(root,'src/engine/core/battle.ts'));
const {reactionMoveIds}=require(path.join(root,'src/engine/core/move-reactions.ts'));
const {battleTargetMode,supportMoves}=require(path.join(root,'src/engine/core/support-moves.ts'));
const {areaMoves}=require(path.join(root,'src/engine/core/area-moves.ts'));
const ids=supportedBattleMoves(),hashes={},fixtureChoices=require('./move-fixture-choices.cjs');
function hash(key,value){assert(!Object.hasOwnProperty.call(hashes,key));hashes[key]=crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')}
function fixture(id,level){
 return {a:{moves:id==='struggle'?[{id:'tackle',pp:0}]:[{id,pp:3}],hp:100,level,...(id==='snore'?{volatile:[{kind:'asleep',sourceId:'a',appliedRound:1,remainingRounds:3}]}:{}),...(['spit-up','swallow'].includes(id)?{modifiers:[{kind:'stockpile',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]}:{})},b:{hp:100,...(id==='synchronoise'?{species:'exeggcute'}:{}),...(id==='dream-eater'?{volatile:[{kind:'asleep',sourceId:'a',appliedRound:1,remainingRounds:3}]}:{})},...(['aurora-veil','rain-dance','sunny-day'].includes(id)?{rules:{weather:true},environment:{weather:'hail',weatherUntil:10,terrain:'none',terrainUntil:0}}:{})};
}
for(const level of [1,5,10,17]){
 for(const id of ids.filter(id=>!reactionMoveIds.includes(id))){
  let state=create(fixtureChoices.setup(id,fixture(id,level)));
  for(const step of fixtureChoices.steps(id))state=command(state,step.command,{policy:step.policy}).result.state;
  if(id==='endeavor')for(const actorId of ['a','b'])state=command(state,{action:'end-turn',actorId}).result.state;
  const mode=battleTargetMode(id),actor=state.combatants.find(c=>c.id==='a');
  const input={action:'attack',actorId:'a',targetId:['self','any','ally'].includes(mode)?'a':'b',moveId:id,...(id==='bulk-up'?{buffChoice:'attack'}:id==='power-trick'?{buffChoice:'str'}:{}),...fixtureChoices.choices(id),...(areaMoves[id]?.pointRange!==undefined?{areaPoint:state.combatants.find(c=>c.id==='b').position}:supportMoves[id]?.effect==='zone'?{areaPoint:actor.position}:{})};
  const meta={range:battleMoveRange(registry,actor,id),timing:battleMoveTiming(state,actor,id,registry.getMove(id)?.timing,input.targetId),blocked:moveBlockedByRecharge(actor,id),mode};
  for(const policy of ['seeded','hit','miss'])hash(id+'@'+level+':'+policy,{meta,response:command(state,input,{policy})});
 }
}
const at=(x,y=0)=>({x,y,elevation:0});
for(const id of reactionMoveIds){
 const crafty=id==='crafty-shield',moveId=crafty?'hypnosis':id==='light-screen'?'ember':'tackle',ally=id==='baby-doll-eyes'||crafty,opening=id==='quick-guard',reactor=ally?'c':'b';
 let state=create({a:{moves:[moveId],...(crafty?{level:17,scores:{wis:30}}:{})},b:{...(ally?{}:{moves:[id]}),...(id==='grudge'?{hp:1}:{}),...(id==='endure'?{hp:4,tempHP:2}:{}),...(id==='withdraw'?{ac:12}:{})},...(ally?{extra:[{id:'c',side:1,spec:{moves:[id],position:at(5,5)}}]}:{}),initiative:opening?[20,1]:ally?[1,15,20]:[1,20]});
 while(state.initiative[state.turn.slotIndex].combatantIds[0]!=='a')state=command(state,{action:'end-turn',actorId:state.initiative[state.turn.slotIndex].combatantIds[0]},{policy:'max'}).result.state;
 const pending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId},{policy:crafty?'min':'max',...(id==='withdraw'?{faces:[11]}:{})});
 assert(pending.result.state.pendingMoveReaction,id+' did not produce reaction');
 assert.deepEqual(pending.result.state.pendingMoveReaction.offer.moveIds,[id]);
 assert.equal(pending.result.state.pendingMoveReaction.offer.actorId,reactor);
 const response={action:'move-reaction',actorId:reactor,moveId:id};
 for(const policy of ['min','max'])hash(id+':selected:'+policy,{pending,response:command(pending.result.state,response,{policy})});
 hash(id+':declined',{pending,response:command(pending.result.state,{...response,moveId:undefined},{policy:'max'})});
}
fs.writeFileSync(process.argv[2],JSON.stringify({ids,hashes},null,2)+'\n');
console.log('Captured '+Object.keys(hashes).length+' full deterministic responses across '+ids.length+' registered moves');
