const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { setTimeout: sleep } = require('node:timers/promises');

const container = 'pokemondnd-rf3b-migration-' + randomUUID();
const docker = (args, input) => execFileSync('docker', args, { encoding:'utf8', input, stdio:['pipe','pipe','pipe'] }).trim();
const psql = (db, query) => docker(['exec','-i',container,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',db], query);
const run = (program, ...args) => docker(['exec',container,program,...args]);
const campaign = randomUUID();
const other = randomUUID();
const legacy = randomUUID();
const current = randomUUID();
const region = randomUUID();
const definition = randomUUID();
const adventure = randomUUID();
const visit = randomUUID();
const oldTables = ['users','accounts','sessions','campaigns','campaign_members','campaign_invitations','campaign_characters',
  'campaign_pokemon','campaign_encounters','campaign_encounter_events','campaign_encounter_history'];
const compare = tables => 'select jsonb_build_object(' + tables.map(table =>
  `'${table}', (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)), '[]') from ${table} t)`).join(',') + ');';

const migration = readFileSync('migrations/rf3-adventure-foundation.sql', 'utf8');
const profiles = readFileSync('migrations/rf3b1-trainer-skill-profile.sql', 'utf8');
const questAuthoring = readFileSync('migrations/rf3d-quest-authoring.sql', 'utf8');
const phases = [
  'drizzle/0000_tired_purifiers.sql', 'drizzle/0001_clean_squadron_supreme.sql', 'drizzle/0002_careless_penance.sql',
  'migrations/phase-6.5.9.sql', 'migrations/phase-7a.sql', 'migrations/phase-7b.sql',
  'migrations/phase-7d.sql', 'migrations/phase-7e-a.sql', 'migrations/ux-8.1-encounter-archive.sql',
];
const newTables = ['campaign_progress','adventure_chapters','adventure_regions','adventure_locations','adventure_connections',
  'adventure_definitions','adventure_scenes','adventure_objectives','adventure_runs','adventure_visits','adventure_objective_progress',
  'adventure_requests','adventure_events','adventure_receipts','adventure_encounter_links'];
const all = compare(oldTables.concat(newTables));

async function verifyMigration() {
  docker(['run','--rm','--pull=never','-d','--network','none','--name',container,
    '-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine']);
  try {
    let ready = false;
    for (let i=0; i<40 && !ready; i++) {
      try { ready = run('pg_isready','-U','postgres','-h','127.0.0.1').includes('accepting connections'); } catch {}
      if (!ready) await sleep(500);
    }
    assert(ready, 'Disposable PostgreSQL did not start');
    for (const path of phases) psql('postgres', readFileSync(path,'utf8'));
    for (const db of ['clean','upgrade','rollback']) run('createdb','-U','postgres','-T','postgres',db);
    run('createdb','-U','postgres','restored');
    psql('upgrade', `
      insert into users(id,name) values ('owner','Owner'),('player','Player');
      insert into campaigns(id,owner_id,name,settings,started_at) values
        ('${campaign}','owner','Legacy campaign','{"allowLateJoin":false}',null),
        ('${other}','owner','Started campaign','{"allowLateJoin":true}','2026-01-02T03:04:05Z');
      with member as (insert into campaign_members(campaign_id,user_id) values ('${campaign}','player') returning id),
      trainer as (insert into campaign_characters(member_id,name) select id,'Trainer' from member returning id)
      insert into campaign_pokemon(character_id,name,number,data) select id,'Pikachu',25,'{"hp":12,"xp":33}' from trainer;
      insert into campaign_invitations(campaign_id,created_by,code_hash,expires_at,max_uses,use_count)
        values ('${campaign}','owner','fixture','2026-12-02T03:04:05Z',2,1);
      insert into campaign_encounters(id,campaign_id,created_by,status,version,state,lobby,archived_at,archived_by) values
        ('${legacy}','${campaign}','owner','completed',3,'{"status":"completed","version":3,"rngState":19}','{"ready":{}}',now(),'owner'),
        ('${current}','${other}','owner','active',2,'{"modelVersion":2,"status":"active","version":2,"rngState":23}',null,null,null);
      insert into campaign_encounter_events(encounter_id,version,actor_id,kind) values
        ('${legacy}',1,'owner','start'),('${legacy}',3,'owner','completed'),('${current}',2,'owner','start');
      insert into campaign_encounter_history(id,campaign_id,summary) values
        ('${legacy}','${campaign}','{"result":"victory","rewards":[33]}');
    `);
    const legacyBefore = psql('upgrade', compare(oldTables));
    psql('rollback', migration.replace(/COMMIT;\s*$/, 'ROLLBACK;'));
    assert.equal(psql('rollback', "select to_regclass('campaign_progress') is null"), 't');
    assert.equal(psql('rollback', "select count(*) from pg_constraint where conname='campaign_encounters_scope_unique'"), '0');
    const start = Date.now();
    psql('upgrade', migration);
    const upgradeMs = Date.now() - start;
    psql('clean', migration);
    assert.equal(psql('upgrade', compare(oldTables)), legacyBefore);
    assert.equal(psql('upgrade', 'select count(*) from campaign_progress'), '0');
    const schema = db => run('pg_dump','-U','postgres','-d',db,'--schema-only')
      .split(/\r?\n/).filter(line => !/^\\(restrict|unrestrict) /.test(line)).join('\n');
    assert.equal(schema('upgrade'), schema('clean'));
    const trainerBefore=psql('upgrade','select to_jsonb(t) from campaign_characters t');
    psql('rollback',migration);
    psql('rollback',profiles.replace(/COMMIT;\s*$/, 'ROLLBACK;'));
    assert.equal(psql('rollback', "select count(*) from pg_attribute where attrelid='campaign_characters'::regclass and attname='skill_profile'"),'0');
    psql('clean',profiles);
    psql('upgrade',profiles);
    psql('clean',questAuthoring);
    psql('upgrade',questAuthoring);
    assert.equal(psql('upgrade',"select column_default is not null from information_schema.columns where table_name='adventure_objectives' and column_name='depends_on'"),'t');
    assert.equal(schema('upgrade'),schema('clean'));
    assert.equal(psql('upgrade', "select to_jsonb(t)-'skill_profile' from campaign_characters t where skill_profile is null"),trainerBefore);
    assert.throws(()=>psql('upgrade', "update campaign_characters set skill_profile='[]'::jsonb"),/campaign_characters_skill_profile_check/);
    assert.equal(schema('upgrade'),schema('clean'));
    psql('upgrade', `
      begin;
      insert into adventure_regions(id,campaign_id,title,source) values ('${region}','${campaign}','Region','custom');
      insert into adventure_locations values ('${region}','landing','Landing','The arrival point');
      insert into adventure_definitions(id,campaign_id,region_id,title,mode,entry_scene)
        values ('${definition}','${campaign}','${region}','Published adventure','open-ended','landing');
      insert into adventure_scenes values ('${definition}','${region}','landing','landing','Opening','Opening narrative','[]');
      insert into adventure_runs(id,campaign_id,definition_id,seed) values ('${adventure}','${campaign}','${definition}','999');
      insert into adventure_visits(id,run_id,definition_id,scene_key,ordinal) values ('${visit}','${adventure}','${definition}','landing',1);
      insert into campaign_progress (campaign_id,revision,run_id,visit_id) values ('${campaign}',1,'${adventure}','${visit}');
      insert into adventure_events(campaign_id,revision,actor_id,kind,detail) values ('${campaign}',1,'owner','adventure-begun','{}');
      insert into adventure_receipts(campaign_id,actor_id,command_id,fingerprint,result)
        values ('${campaign}','owner',gen_random_uuid(),'test','{"revision":1}');
      commit;
    `);
    assert.throws(() => psql('upgrade', `insert into adventure_encounter_links(campaign_id,run_id,visit_id,encounter_id,status)
      values ('${campaign}','${adventure}','${visit}','${current}','linked')`), /foreign key/);
    assert.throws(() => psql('upgrade', `insert into campaign_progress(campaign_id,run_id,visit_id)
      values ('${other}','${adventure}','${visit}')`), /foreign key/);
    assert.throws(() => psql('upgrade', `delete from campaigns where id='${campaign}'`), /foreign key/);
    run('pg_dump','-U','postgres','-Fc','-d','upgrade','-f','/tmp/adventure.dump');
    run('pg_restore','-U','postgres','-d','restored','--exit-on-error','/tmp/adventure.dump');
    assert.equal(psql('restored', all), psql('upgrade', all));
    assert.equal(schema('restored'), schema('upgrade'));
    console.log(`PostgreSQL 17: clean, legacy upgrade (${upgradeMs} ms fixture), rollback before commit, scope and retention constraints, and backup/restore passed.`);
  } finally {
    docker(['stop',container]);
  }
}

verifyMigration().catch(error => { console.error(error.message); process.exitCode=1; });
