const {execFileSync,spawnSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {setTimeout:sleep}=require('node:timers/promises');
const container='pokemondnd-mp1-'+randomUUID();
const docker=(args,input)=>execFileSync('docker',args,{encoding:'utf8',input,stdio:['pipe','pipe','pipe']}).trim();
const psql=(database,query)=>docker(['exec','-i',container,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],query);
const phases=['drizzle/0000_tired_purifiers.sql','drizzle/0001_clean_squadron_supreme.sql','drizzle/0002_careless_penance.sql',
 'migrations/phase-6.5.9.sql','migrations/phase-7a.sql','migrations/phase-7b.sql','migrations/phase-7d.sql',
 'migrations/phase-7e-a.sql','migrations/ux-8.1-encounter-archive.sql'];
async function main(){
 docker(['run','--rm','-d','--pull=never','--name',container,'-p','127.0.0.1::5432',
   '-e','POSTGRES_PASSWORD=postgres','postgres:17-alpine']);
 try{
  let ready=false;
  for(let i=0;i<60&&!ready;i++){try{ready=docker(['exec',container,'pg_isready','-U','postgres','-h','127.0.0.1']).includes('accepting connections');}catch{}if(!ready)await sleep(500);}
  if(!ready)throw Error('Disposable PostgreSQL did not become ready.');
  for(const path of phases)psql('postgres',readFileSync(path,'utf8'));
  for(const database of ['mp1','rf3b']){
   docker(['exec',container,'createdb','-U','postgres','-T','postgres',database]);
   for(const path of ['migrations/rf3-adventure-foundation.sql','migrations/rf3b1-trainer-skill-profile.sql','migrations/mp1-world-presence.sql'])psql(database,readFileSync(path,'utf8'));
   psql(database,"insert into users(id,name) values ('dev-test-trainer-001','Disposable Test Trainer')");
  }
  const mapping=docker(['port',container,'5432/tcp']).split(':').pop();
  process.env.MP1_VERIFY_DISPOSABLE_DB='true';
  process.env.RF3B_WORLD_BROWSER='true';
  process.env.DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:'+mapping+'/mp1';
  process.env.NEXTAUTH_URL='http://127.0.0.1:0';
  process.env.NEXTAUTH_SECRET='mp1-disposable-test-secret';
  const {run}=require('./world-presence.integration.cjs');
  await require('./invitation-dev-login.integration.cjs').main(run,'mp1');
  const browser=spawnSync(process.execPath,['tests/world-modal.integration.cjs'],{stdio:'inherit',env:{...process.env,
   RF3B_VERIFY_DISPOSABLE_DB:'true',RF3B_WORLD_BROWSER:'true',DATABASE_URL:'postgresql://postgres:postgres@127.0.0.1:'+mapping+'/rf3b',
   NEXTAUTH_SECRET:'mp1-disposable-test-secret'}});
  if(browser.error)throw browser.error;
  if(browser.status!==0)throw Error('Owner-approved activity panel and solo world browser suite failed (exit '+browser.status+').');
 }finally{
  try{docker(['stop',container]);}catch{}
 }
}
main().catch(error=>{console.error(error);try{docker(['stop',container]);}catch{}process.exitCode=1;});
