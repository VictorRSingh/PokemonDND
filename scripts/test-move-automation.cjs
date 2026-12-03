// Fail-closed move regression entry point; no database or web-server dependencies.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),tests=fs.readdirSync(path.join(root,'tests')).filter(name=>/^move-.*\.test\.cjs$/.test(name)).sort();
const commands=[['scripts/compile-handbook-moves.cjs'],['scripts/audit-move-capabilities.cjs','--check'],...tests.map(name=>['tests/'+name]),['scripts/move-sandbox.cjs','--smoke','1,5,10,17']];
let failed=0;
for(const args of commands){
 console.log('\n=== '+args.join(' ')+' ===');
 const r=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit',timeout:120000});
 if(r.status!==0||r.error){failed++;console.error(r.error?.message??('Exit '+r.status));}
}
console.log((commands.length-failed)+'/'+commands.length+' move automation checks passed');
process.exitCode=failed?1:0;
