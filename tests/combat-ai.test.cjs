// Run against compiled engine: node tests/combat-ai.test.cjs /path/to/compiled/core
const assert=require('node:assert/strict');const {decideEnemy,executeEnemy}=require(process.argv[2]+'/combat-ai.js');
const pos=x=>({x,y:0,elevation:0});const mon=(id,side,x)=>({id,sideId:side,kind:'pokemon',deployment:'active',currentHP:10,maximumHP:10,position:pos(x),speed:{walking:30},volatile:[],pokemon:{speciesId:id,learnedMoves:[{moveId:'scratch',pp:{kind:'limited',remaining:2}}]}});
const a=mon('a','side-1',0),b=mon('b','side-0',5);const r={getSpecies:()=>({size:'medium',immunities:[],resistances:[],vulnerabilities:[]}),getMove:id=>id==='scratch'?{range:'melee',timing:'1 action',typing:{kind:'fixed',type:'normal'}}:undefined};const s={status:'active',version:1,rules:{battlefield:'grid',trackPP:true},combatants:[a,b],initiative:[{combatantIds:['a']}],turn:{slotIndex:0,resources:{actionAvailable:true},movementRemaining:{a:30}},reactionAvailable:{}};const bounds={minX:0,maxX:50,minY:0,maxY:0};const decide=(state=s)=>decideEnemy(state,r,'a',{},bounds,'normal');
assert.equal(decide().kind,'attack');assert.deepEqual(decide(),decide());assert.equal(decide({...s,turn:{...s.turn,resources:{actionAvailable:false}}}).kind,'end');assert.equal(decide({...s,combatants:[a,{...b,position:pos(20)}]}).kind,'move');assert.equal(decide({...s,combatants:[{...a,pokemon:{...a.pokemon,learnedMoves:[]}},b]}).kind,'dodge');assert.equal(decide({...s,combatants:[{...a,volatile:[{kind:'asleep'}]},b]}).kind,'end');assert.equal(decideEnemy({...s,combatants:[a,{...b,position:pos(20)}]},r,'a',{'5,0':'wall'},bounds,'normal').kind,'dodge');console.log('7 targeted decision assertions passed');
const {planReactions}=require(process.argv[2]+'/combat-ai.js');
const plan=(mode,enabled=true,state=s)=>planReactions(state,r,'b',['a'],mode,enabled,'hard');
assert.equal(plan('automated').automatic[0].actorId,'a');
assert.deepEqual(plan('human').manual,['a']);
assert.deepEqual(plan('assisted').manual,['a']);
assert.deepEqual(plan('automated',false).manual,['a']);
assert.deepEqual(plan('automated',true,{...s,rules:{...s.rules,rollMode:'manual'}}).manual,['a']);
assert.deepEqual(planReactions(s,r,'a',['b'],'automated',true,'hard').manual,['b']);
assert.match(decideEnemy(s,r,'a',{},bounds,'hard').reason,/\(hard\)/);
assert.match(decideEnemy(s,r,'a',{},bounds,'easy').reason,/\(easy\)/);
console.log('8 additional reaction and difficulty assertions passed');
