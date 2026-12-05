const {execFileSync}=require('node:child_process'),{readFileSync}=require('node:fs'),{randomUUID}=require('node:crypto'),{setTimeout:sleep}=require('node:timers/promises');
const name='rf4-health-'+randomUUID(),password=randomUUID();
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const files=['drizzle/0000_tired_purifiers.sql','drizzle/0001_clean_squadron_supreme.sql','drizzle/0002_careless_penance.sql','migrations/phase-6.5.9.sql','migrations/phase-7a.sql','migrations/phase-7b.sql','migrations/phase-7d.sql','migrations/phase-7e-a.sql','migrations/ux-8.1-encounter-archive.sql','migrations/rf3-adventure-foundation.sql','migrations/rf3b1-trainer-skill-profile.sql','migrations/rf3d-quest-authoring.sql','migrations/rf4-ownership-progression.sql','migrations/2d-capture-inventory.sql','migrations/2d-shop-inventory.sql','migrations/2d-economy-expansion.sql'];
async function run(){
 docker(['run','--rm','--pull=never','-d','--name',name,'-p','127.0.0.1::5432','-e','POSTGRES_PASSWORD='+password,'-e','POSTGRES_DB=rf4b','postgres:17-alpine']);
 try{
 let ready=false;for(let i=0;i<50&&!ready;i++){try{ready=docker(['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres','-d','rf4b']).includes('accepting connections')}catch{}if(!ready)await sleep(500);}
 if(!ready)throw Error('Disposable PostgreSQL did not start');
 const sql=query=>docker(['exec','-i',name,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','rf4b'],query);
 for(const file of files)sql(readFileSync(file,'utf8'));
 sql("insert into users(id,name) values ('dev-test-trainer-001','Test Trainer');");
 const port=docker(['port',name,'5432/tcp']).match(/127\.0\.0\.1:(\d+)/)?.[1];if(!port)throw Error('No disposable loopback port');
 const env={...process.env,DATABASE_URL:'postgresql://postgres:'+password+'@127.0.0.1:'+port+'/rf4b',NEXTAUTH_SECRET:randomUUID()+randomUUID(),RF4B_VERIFY_DISPOSABLE_DB:'true'};
 if(process.argv[2]==='recovery')env.RF3B_WORLD_BROWSER='true';
 execFileSync(process.execPath,[process.argv[2]==='story'?'tests/story.integration.cjs':process.argv[2]==='shop'?'tests/shop-inventory.integration.cjs':process.argv[2]==='baseline'?'tests/rf4b-progression.integration.cjs':process.argv[2]==='recovery'?'tests/world-recovery.integration.cjs':process.argv[2]==='xp'?'tests/battle-xp.integration.cjs':process.argv[2]==='capture'?'tests/capture-inventory.integration.cjs':'tests/persistent-health.integration.cjs'],{env,stdio:'inherit',timeout:120000});
 }finally{docker(['stop',name]);}
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
