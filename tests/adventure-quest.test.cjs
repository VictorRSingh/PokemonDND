const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,file);
const {adventureInput,bellwater}=require('../src/engine/core/adventure.ts');
const fixture=()=>structuredClone(bellwater);
const parse=definition=>adventureInput.safeParse(definition);

const valid=fixture();
valid.objectives=[...valid.objectives,{key:'first',title:'Find the key',required:true,dependsOn:[]},
  {key:'second',title:'Open the gate',required:false,dependsOn:['first']}];
valid.scenes[0].choices[0].objective='first';
valid.scenes[0].choices[0].dialogue=[{speaker:'Ferrymaster',text:'The key is near the old dock.'}];
valid.scenes[2].choices[0].requires=['first'];
assert.equal(parse(valid).success,true,'valid quest chain, dialogue and action gate parse');
assert.deepEqual(parse(valid).data.scenes[0].choices[0].dialogue,[{speaker:'Ferrymaster',text:'The key is near the old dock.'}]);
assert.deepEqual(parse(valid).data.objectives[0].dependsOn,[]);

const unknown=fixture();unknown.scenes[0].choices[0].requires=['missing'];
assert.equal(parse(unknown).success,false,'unknown objective gate rejected');
const cycle=fixture();cycle.objectives=[{key:'a',title:'A',required:false,dependsOn:['b']},{key:'b',title:'B',required:false,dependsOn:['a']}];
assert.equal(parse(cycle).success,false,'cyclic objective progression rejected');
const self=fixture();self.objectives[0].dependsOn=['signal'];
assert.equal(parse(self).success,false,'self-dependent objective rejected');
const badSpeaker=fixture();badSpeaker.scenes[0].choices[0].dialogue=[{speaker:'',text:'Hello'}];
assert.equal(parse(badSpeaker).success,false,'invalid dialogue rejected');

console.log('Adventure quest authoring: objective chains, gated actions, dialogue, unknown references and cycles PASS');
