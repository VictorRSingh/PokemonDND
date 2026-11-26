const ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {authoritativeSummary}=require('../src/engine/core/persistent-history.ts');
const state={status:'completed',result:{kind:'victory',winner:'side-0'},combatants:[{id:'a',name:'A',sideId:'side-0',currentHP:3,maximumHP:10}]};
const result=authoritativeSummary(state,2,[{kind:'attack',details:{message:'Hit'}},{kind:'end-turn',details:null}]);
assert.equal(result.round,2);assert.equal(result.result.winner,'side-0');assert.equal(result.participants[0].currentHP,3);assert.deepEqual(result.log,['Hit','end-turn']);assert.throws(()=>authoritativeSummary({...state,status:'active'},2,[]));assert.throws(()=>authoritativeSummary(state,0,[]));console.log('6 Phase 7D assertions passed');
