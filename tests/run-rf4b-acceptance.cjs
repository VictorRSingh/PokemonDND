// Run the authenticated RF.4B integrations in separate disposable containers.
// Each child owns one fresh database and removes only its uniquely named container.
const { execFileSync } = require('node:child_process');

if (process.argv.includes('--run') !== true || process.env.RF4B_ACCEPTANCE_DISPOSABLE !== 'true') {
  throw Error('Explicit opt-in required: RF4B_ACCEPTANCE_DISPOSABLE=true node tests/run-rf4b-acceptance.cjs --run');
}

for (const suite of ['xp', 'capture', 'baseline']) {
  console.log(`\n=== RF.4B ${suite} integration on a fresh disposable PostgreSQL ===`);
  execFileSync(process.execPath, ['tests/run-health-disposable.cjs', suite], {
    env: { ...process.env, RF4B_ACCEPTANCE_DISPOSABLE: undefined },
    stdio: 'inherit',
    timeout: 180_000,
  });
}
console.log('\nAll RF.4B acceptance suites passed.');
