const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {setTimeout:sleep}=require('node:timers/promises');
const container='pokemondnd-archive-test-'+randomUUID();
const docker=(args,input)=>execFileSync('docker',args,{encoding:'utf8',input,stdio:['pipe','pipe','pipe']}).trim();
const sql=source=>docker(['exec','-i',container,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],source);
const apply=file=>sql(readFileSync(file,'utf8'));
const campaign='00000000-0000-4000-8000-000000000001', encounter='00000000-0000-4000-8000-000000000002';
const migration='migrations/ux-8.1-encounter-archive.sql';
const integrity=`SELECT jsonb_build_array(
 (SELECT to_jsonb(e)-'archived_at'-'archived_by'-'updated_at' FROM campaign_encounters e WHERE id='${encounter}'),
 (SELECT jsonb_agg(to_jsonb(e)) FROM campaign_encounter_events e WHERE encounter_id='${encounter}'),
 (SELECT to_jsonb(h) FROM campaign_encounter_history h WHERE id='${encounter}'),
 (SELECT jsonb_agg(to_jsonb(p)) FROM campaign_pokemon p)
);`;
async function run(){
 docker(['run','--rm','--pull=never','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine']);
 try {
  let ready=false;
  for(let i=0;i<40&&!ready;i++){
   try{ready=docker(['exec',container,'pg_isready','-U','postgres','-h','127.0.0.1']).includes('accepting connections');}catch{}
   if(!ready)await sleep(500);
  }
  assert.ok(ready,'disposable PostgreSQL did not start');
  for(const file of ['drizzle/0000_tired_purifiers.sql','drizzle/0001_clean_squadron_supreme.sql','drizzle/0002_careless_penance.sql',
   'migrations/phase-6.5.9.sql','migrations/phase-7a.sql','migrations/phase-7b.sql','migrations/phase-7d.sql','migrations/phase-7e-a.sql'])apply(file);
  sql(`INSERT INTO users(id) VALUES ('creator'),('test-audit-actor');
  INSERT INTO campaigns(id,owner_id,name,settings) VALUES ('${campaign}','creator','Archive fixture','{}');
  WITH member AS (INSERT INTO campaign_members(campaign_id,user_id) VALUES ('${campaign}','creator') RETURNING id),
  trainer AS (INSERT INTO campaign_characters(member_id,name) SELECT id,'Archive trainer' FROM member RETURNING id)
  INSERT INTO campaign_pokemon(character_id,name,number,data) SELECT id,'Pikachu',25,'{"hp":8,"pp":12,"xp":30}' FROM trainer;
  INSERT INTO campaign_encounters(id,campaign_id,created_by,status,version,state,lobby) VALUES
   ('${encounter}','${campaign}','creator','completed',7,'{"hp":8,"pp":12,"xp":30}','{"ready":true}');
  INSERT INTO campaign_encounter_events(encounter_id,version,actor_id,kind) VALUES ('${encounter}',7,'creator','completed');
  INSERT INTO campaign_encounter_history(id,campaign_id,summary) VALUES ('${encounter}','${campaign}','{"outcome":"victory","rewards":[30]}');`);
  const before=sql(integrity);
  apply(migration);
  assert.equal(sql(integrity),before);
  assert.equal(sql("SELECT count(*) FROM campaign_encounters WHERE archived_at IS NULL AND archived_by IS NULL;"),'1');
  assert.equal(sql(`INSERT INTO campaign_encounters(id,campaign_id,created_by,status,version,state)
   VALUES (gen_random_uuid(),'${campaign}','creator','setup',0,'{}') RETURNING archived_at IS NULL AND archived_by IS NULL;`),'t');
  assert.throws(()=>sql(`UPDATE campaign_encounters SET archived_at=now(),status='active' WHERE id='${encounter}';`),/archive_lifecycle_check/);
  assert.throws(()=>sql(`UPDATE campaign_encounters SET archived_at=now(),archived_by='unknown' WHERE id='${encounter}';`),/foreign key/);
  sql(`UPDATE campaign_encounters SET archived_at=now(),archived_by='test-audit-actor' WHERE id='${encounter}';
   DELETE FROM users WHERE id='test-audit-actor';`);
  assert.equal(sql(`SELECT archived_at IS NOT NULL AND archived_by IS NULL FROM campaign_encounters WHERE id='${encounter}';`),'t');
  assert.equal(sql(integrity),before);
  sql(`UPDATE campaign_encounters SET archived_at=NULL,archived_by=NULL WHERE id='${encounter}';`);
  assert.equal(sql(integrity),before);
  assert.match(sql("SELECT indexdef FROM pg_indexes WHERE indexname='campaign_encounters_unarchived_updated_idx';"),/archived_at IS NULL/);
  console.log('PostgreSQL 17 migration passed against the full baseline chain, with snapshots, roster, events, rewards, actor deletion and defaults verified');
 } finally {
  docker(['stop',container]);
 }
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
