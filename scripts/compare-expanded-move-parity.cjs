// Compare an expanded move registry to a verified baseline; old IDs/order and complete response hashes must match.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const [before,after]=process.argv.slice(2);
assert(before&&after,'Usage: node scripts/compare-expanded-move-parity.cjs <baseline.json> <candidate.json>');
const b=JSON.parse(fs.readFileSync(before,'utf8')),a=JSON.parse(fs.readFileSync(after,'utf8')),old=new Set(b.ids);
assert.deepEqual(a.ids.filter(id=>old.has(id)),b.ids,'Existing move registry coverage/order changed');
const keys=Object.keys(b.hashes),diff=keys.filter(k=>b.hashes[k]!==a.hashes[k]);
console.log(JSON.stringify({oldIds:b.ids.length,newIds:a.ids.length-b.ids.length,existingCases:keys.length,newCases:Object.keys(a.hashes).length-keys.length,mismatches:diff},null,2));
assert.equal(diff.length,0,'Existing behavioral comparisons changed');
