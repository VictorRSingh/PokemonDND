const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { setTimeout: sleep } = require('node:timers/promises');
const name = 'pokemondnd-rf4-smoke-' + randomUUID();
const docker = (args,input) => execFileSync('docker',args,{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const sql = (db,query) => docker(['exec','-i',name,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],query);
const files = ['drizzle/0000_tired_purifiers.sql','drizzle/0001_clean_squadron_supreme.sql','drizzle/0002_careless_penance.sql','migrations/phase-6.5.9.sql','migrations/phase-7a.sql','migrations/phase-7b.sql','migrations/phase-7d.sql','migrations/phase-7e-a.sql','migrations/ux-8.1-encounter-archive.sql','migrations/rf3-adventure-foundation.sql','migrations/rf3b1-trainer-skill-profile.sql'];
const migration = readFileSync('migrations/rf4-ownership-progression.sql','utf8');
const original = "select jsonb_build_object('trainers',(select jsonb_agg(to_jsonb(t)-'campaign_id' order by id) from campaign_characters t),'pokemon',(select jsonb_agg(to_jsonb(p)-'campaign_id' order by id) from campaign_pokemon p));";
async function main() {
  docker(['run','--rm','--pull=never','-d','--network','none','--name',name,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine']);
  try {
    let ready=false;
    for(let i=0;i<40&&!ready;i++){try{ready=docker(['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres']).includes('accepting connections');}catch{} if(!ready)await sleep(500);}
    assert(ready);
    for(const file of files)sql('postgres',readFileSync(file,'utf8'));
    for(const db of ['clean','upgrade','rollback'])docker(['exec',name,'createdb','-U','postgres','-T','postgres',db]);
    sql('upgrade',`insert into users(id,name) values ('fixture','Fixture');
      with c as (insert into campaigns(owner_id,name,settings) values ('fixture','Legacy','{}') returning id),
      m as (insert into campaign_members(campaign_id,user_id) select id,'fixture' from c returning id),
      t as (insert into campaign_characters(member_id,name) select id,'Roster' from m returning id)
      insert into campaign_pokemon(character_id,name,number,data) select id,'Eevee',133,'{"hp":12}' from t;`);
    const before=sql('upgrade',original);
    sql('rollback',migration.replace(/COMMIT;\s*$/,'ROLLBACK;'));
    assert.equal(sql('rollback',"select to_regclass('campaign_team_slots') is null"),'t');
    sql('clean',migration); sql('upgrade',migration);
    assert.equal(sql('upgrade',original),before);
    assert.equal(sql('upgrade',"select count(*) from campaign_pokemon p join campaign_characters t on p.character_id=t.id join campaign_members m on t.member_id=m.id where p.campaign_id=t.campaign_id and t.campaign_id=m.campaign_id"),'1');
    assert.equal(sql('upgrade','select count(*) from campaign_team_slots'),'0');
    assert.throws(()=>sql('upgrade','update campaign_pokemon set campaign_id=gen_random_uuid()'));
    console.log('RF.4 disposable PostgreSQL: clean migration, legacy backfill, ownership preservation, scope constraint and rollback passed.');
  }finally{docker(['stop',name]);}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
