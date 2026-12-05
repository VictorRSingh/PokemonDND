const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {worldRenderIndices}=require('../src/lib/world-render.ts');
const {drawBellwater,drawWorldPokemon}=require('../src/lib/bellwater-canvas.ts');
const {initialPreview}=require('../src/lib/bellwater-preview.ts');
const {sampleMotion}=require('../src/lib/bellwater-motion.ts');
const members=[{id:'eevee'},{id:'charmander'},{id:'squirtle'}];
assert.deepEqual(worldRenderIndices(members,true,'charmander'),[1],'multiplayer displays the server-selected owned Pokémon only');
assert.deepEqual(worldRenderIndices(members,true,'missing'),[0],'unknown presence safely falls back to one visible Pokémon');
assert.deepEqual(worldRenderIndices(members,false),[0,1,2],'solo retains party rendering');
const indices=worldRenderIndices(members,true,'charmander');
const poses=sampleMotion({...initialPreview(),followers:[{x:13,y:13},{x:13,y:14}]},null,0,['up','down','left']);
const fallbackColors=[],ctx={fillStyle:'',fillRect(x,y,w,h){if(['#bf985d','#69a8bb','#75b889'].includes(this.fillStyle))fallbackColors.push(this.fillStyle);},drawImage(){},setLineDash(){},strokeRect(){},fillText(){}};
drawBellwater(ctx,initialPreview(),[],[],indices.map(index=>poses[index]),0,true);
assert.deepEqual(fallbackColors,['#bf985d'],'the renderer draws exactly the selected local Pokémon even when its assets are unavailable');
function renderedSize(width,height){
 const calls=[],ctx={fillStyle:'',fillRect(){},drawImage(...args){calls.push(args)}};
 const image={complete:true,naturalWidth:width*4,naturalHeight:height*8};
 drawWorldPokemon(ctx,{position:{x:1,y:1},direction:'down',moving:false},{complete:false},
  {idle:{image,width,height,durations:[1]},walk:null},0,true);
 return calls[0].slice(-2);
}
assert.deepEqual(renderedSize(32,32),[24,24],'square frames fit the common sprite box without distortion');
assert.deepEqual(renderedSize(32,40),[20.8,26],'tall frames fit the same height while preserving aspect ratio');
console.log('Multiplayer world rendering selects the authoritative Pokémon; solo party remains; sprite frames use consistent aspect-preserving bounds PASS');
