// Inventory of catalog rules and candidate engine dependencies. Classification is advisory.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {registry} = require('./move-sandbox.cjs');
const {supportedBattleMoves} = require('../src/engine/core/battle.ts');
const {compiledDirectMoves} = require('../src/engine/core/compiled-direct-moves.ts');
const {compiledReactionMoves} = require('../src/engine/core/compiled-reaction-moves.ts');
const {compiledAreaMoves} = require('../src/engine/core/compiled-area-moves.ts');
const coverage = require('../docs/implementation/move-automation-audit.json');
const priorAudit = JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/implementation/move-capability-audit.json'),'utf8'));
const priorStarterPriority = new Map(priorAudit.catalog.map(move=>[move.id,move.starterPriority]));
const confirmed = require('../docs/implementation/verified-handbook-moves.json');
const sources = require('../public/data/move_list.json');

const normalize = text => String(text ?? '').replace(/\s+/g, ' ').trim();
const rules = {
 'action-delegation': [/another player may immediately take an action/i, 'missing'],
 'instant-faint': [/instantly cause .*? to faint|roll a d20.*? (?:immediately faints|the target faints)/i, 'missing'],
 'battle-reward': [/prize money|cash .*?end of combat/i, 'missing'],
 'damage': [/\bdamage\b/i, 'available'],
 'damage-roll': [/\b\d+d\d+\s*(?:\+\s*MOVE\s+)?(?:\w+\s+)?damage\b/i, 'available'],
 'damage-formula': [/damage equal to|amount of damage equal|damage (?:is )?dealt (?:is )?equal|damage equals/i, 'partial'],
 'healing': [/regain\w* .*?(?:HP|hit\s*points)|recover\w* .*?(?:HP|hit\s*points)|restor\w* .*?(?:HP|hit\s*points)|heal\w* |(?:restored|regained) by the user/i, 'available'],
 'temporary-hp': [/temporary (?:HP|hit points)/i, 'available'],
 'hp-assignment': [/current (?:HP|health points|hit points).{0,35}(?:equal to|average|half)|current health points to the average/i, 'missing'],
 'save': [/\b(?:STR|DEX|CON|INT|WIS|CHA)\b\s*(?:sav(?:e|ing)|check)|saving throw against/i, 'available'],
 'save-half': [/(?:half|halved).{0,35}(?:on a success|on a save|successful save|on a successful)/i, 'available'],
 'save-margin': [/fails? (?:the |this )?sav(?:e|ing throw) by|fail (?:the |this )?sav(?:e|ing throw) by/i, 'available'],
 'attack-roll': [/\b(?:melee|ranged|normal) attack|attack roll/i, 'available'],
 'advantage': [/\badvantage\b/i, 'available'],
 'disadvantage': [/\bdisadvantage\b/i, 'available'],
 'conditions': [/\b(?:poisoned|paralyzed|asleep|sleep|confused|burned|frozen|flinch\w*|prone|grappl\w*|restrain\w*)\b/i, 'available'],
 'blinded-or-deafened': [/\b(?:blind(?:s|ed|ness)|deaf(?:ens|ened|ness))\b/i, 'missing'],
 'condition-transfer': [/transfer a status|status affecting .* is transferred/i, 'missing'],
 'condition-cure': [/remove\w* (?:any |all |the )?(?:conditions?|ailments?|status)|cure\w*|thaw\w*|wake\w* (?:up|a sleeping|the target)/i, 'partial'],
 'stat-modifiers': [/\b(?:AC|ability scores?|saving throws?|attack rolls?|damage rolls?|speed)\b.{0,32}(?:bonus|penalt|increas|decreas|reduc|boost)|(?:bonus|penalt|increas|decreas|reduc|boost).{0,25}\b(?:AC|ability scores?|saving throws?|attack rolls?|damage rolls?|speed)\b|stat changes?/i, 'available'],
 'stat-editing': [/(?:swap|copy|steal|reverse|reset|ignor\w*) (?:any |all |their |its |the |positive )*(?:stat changes?|modifiers?|changes in ability)|positive stat changes/i, 'missing'],
 'area-armor-penalty': [/\b(?:cone|line|circle|radius)\b.*(?:reduce their AC|penalty to (?:their )?AC)/i, 'partial'],
 'conditional-stab': [/at full health .* (?:double|increase) your STAB/i, 'missing'],
 'area-random-condition': [/fails? the save by \d+ or more must roll a d\d+/i, 'missing'],
 'guaranteed-area-hit': [/guaranteed to hit all creatures/i, 'missing'],
 'save-or-attack-next-roll': [/next (?:attack|move).{0,100}sav(?:e|ing throw)|next turn.{0,100}sav(?:e|ing throw).{0,65}advantage/is, 'partial'],
 'recoil': [/\brecoil\b|(?:the user|yourself) takes? (?:typeless )?(?:damage|\d+d\d+)/i, 'available'],
 'drain': [/half (?:the damage done|as many hitpoints)|(?:regain|restor)\w* .{0,45}damage (?:dealt|done)/i, 'available'],
 'multi-hit': [/\b(?:two|three|four|five|multiple)\s+(?:melee |ranged )?(?:attacks?|strikes?)\b|\b(?:another|again|additional) (?:attack|hit|strik\w+)|each (?:hit|projectile|beam|strike)/i, 'partial'],
 'select-multiple-targets': [/up to (?:two|three|four|\d) (?:different |unique )?(?:creatures?|targets?)|(?:two|three|four) (?:unique|different) (?:targets?|creatures?)|any (?:creature|target)\(s\)|do not have to target the same|against any creature\(s\)/i, 'missing'],
 'concentration': [/concentration/i, 'available'],
 'turn-boundary': [/\b(?:beginning|start|end|ends) (?:of |their |its |your |each )*(?:next |following |subsequent )*(?:turns?|rounds?)|begins? (?:their|its|your) turns?/i, 'available'],
 'area-entry-trigger': [/enter\w* (?:this |the |an |that )?(?:area|range|space|zone) (?:for the first time|on their turn)|step\w* into (?:the |this )?(?:area|zone)/i, 'missing'],
 'persistent-zone': [/cloud|zone|wall of |field|terrain|blankets the area/i, 'partial'],
 'cone-targeting': [/\bcone\b/i, 'available'],
 'point-targeting': [/centered on (?:a |the )?point|choose a point in range/i, 'available'],
 'line-targeting': [/\b\d+\s*(?:foot|ft\.?)(?:\s+long)?\s+line\b|wide line/i, 'available'],
 'circle-targeting': [/\b(?:circle|radius|cylinder|sphere)\b/i, 'available'],
 'precise-shape': [/\b(?:cube|wall|spikes?|barrier|line of smoke)\b.{0,35}(?:feet|foot|ft|point|direction|tile)/i, 'partial'],
 'reaction-window': [/\breaction\b/i, 'partial'],
 'roll-stage-choice': [/before the (?:result|roll)|after (?:seeing|you see|rolling)|when (?:hit|damaged|targeted|you are attacked)/i, 'missing'],
 'charge-release': [/charge up|prepare (?:for|to)|(?:on|until) your next turn.{0,90}(?:emerge|use (?:an|your) action|make an? attack|reappear)|hold this move until next turn|soak in solar energy/is, 'available'],
 'untargetability': [/cannot be (?:the target|targeted)|invulnerable|ethereal plane|invisib/i, 'missing'],
 'recharge': [/recharge|cannot be used on consecutive|may not make any attack until/i, 'available'],
 'displacement': [/push\w*|knock\w*.{0,20}back|move up to (?:its|their) speed.{0,35}away/i, 'available'],
 'teleport-or-jump': [/\bteleport\w*|reappear at|leap up|flies up|elevation/i, 'missing'],
 'flee-or-force-switch': [/attempts? to flee|flee(?:s|ing)? from battle|\brun away\b|must (?:be switched|switch out)|cannot flee|forc\w* .{0,18}switch/i, 'partial'],
 'recall-lifecycle': [/switched out|switches? out|switch out|switch(?:ed)? into battle/i, 'available'],
 'inventory-interaction': [/held item|holding|berry|manual price|\binventory\b|plate the user|drive the user/i, 'partial'],
 'damage-type-change': [/damage of a random type|damage of (?:your|the user.s) current type|(?:damage )?type (?:is dependant|depends|changes|of the move)|changes? (?:its|your|their) type|\btypeless\b/i, 'partial'],
 'type-immunity-interaction': [/ignore\w*.{0,32}immunit|immunit\w*.{0,36}(?:relinquish|regardless|lose)|loses its firetyping/i, 'missing'],
 'action-selection-or-denial': [/can only use|cannot (?:use|activate)|may not (?:use|activate)|extra action|another action|choose .*?move to/i, 'partial'],
 'repeat-save': [/repeat the sav(?:e|ing throw)|another .*? sav(?:e|ing throw).{0,35}success/i, 'partial'],
 'move-history': [/last attack|last (?:move|turn)|most recent move|same round|consecutive|damage.{0,45}since (?:the )?(?:end|beginning)|previous (?:move|attack|turn)/i, 'partial'],
 'move-copying': [/fully execute|mimic a target|duplicate the last|use any move|random (?:move|attack)|move at random|move that was just/i, 'missing'],
 'optional-effect': [/\byou (?:may|can choose)\b|before the result/i, 'partial'],
 'ability-interaction': [/effects of its abilities|ignores? any.{0,32}abilit|creature.s abiliti|ability of|suppress\w* abil/i, 'missing'],
 'combat-order': [/initiative|has (?:already )?(?:taken|had).{0,15}turn/i, 'partial'],
 'weather-or-terrain': [/\b(?:harsh sun(?:light)?|rain|sandstorm|hail|psychic terrain|electric terrain|misty terrain|grassy terrain|weather)\b/i, 'partial'],
 'pp-effect': [/\bPP\b|power points/i, 'partial'],
 'level-scaling': [/level (?:5|10|17)/i, 'available'],
};

const supported = supportedBattleMoves();
const registered = new Set(supported);
const reactionWindows = {
 'move-targeted': /targeted by|subject to a .*?attack|ally.*?(?:attacked|attacking)/i,
 'critical-hit': /scores? a critical hit/i,
 'confirmed-hit': /when (?:you are )?hit|when dealt|when subject to/i,
 'damage-proposed': /would otherwise cause|negate .*damage|damage (?:is decreased|dealt|again)|when damaged/i,
 'status-proposed': /subject to a status|suffer from a negative status/i,
 'recovery-or-buff': /HP recovery|boosts its stats|move with a positive effect/i,
 'switch-or-flee': /switch(?:es|ed)? (?:in|out)|flee/i,
 'faint': /(?:fall to 1HP|reduces? you to zero|causes an ally to faint)/i,
 'move-activated': /(?:a|any) move is activated|activates? a (?:fire-type|damaging) move/i,
};

assert.equal(registered.size,supported.length,'Duplicate executable move ID');
const pending = new Set(coverage.pending.map(move => move.id));
const starterMoves = new Set(coverage.pending.filter(move => move.starterMove).map(move => move.id));
assert.equal(registry.moves.length, 673);
assert.equal(registry.moves.length, sources.length);
assert.equal(registered.size + pending.size, registry.moves.length);
const byName = new Map(sources.map(source => [source.name, source]));
const catalog = registry.moves.map(move => {
 const source = byName.get(move.name);
 assert(source, `No local handbook transcription for ${move.name}`);
 assert.notEqual(registered.has(move.id), pending.has(move.id), `Coverage audit is stale for ${move.id}`);
 const text = [source.move_time,source.range,source.duration,source.description,source.higher_levels].map(normalize).join(' ');
 const sourceHash=createHash('sha256').update(JSON.stringify(source)).digest('hex');
 const verified=confirmed.moves[move.id];
 if(verified){
  assert(registered.has(move.id), `Handbook verification lacks an executable handler for ${move.id}`);
  assert.equal(sourceHash,verified,`Handbook verification is stale for ${move.id}`);
 }
 const components = Object.entries(rules).filter(([, [pattern]]) => pattern.test(text)).map(([capability]) => capability);
 if (!components.length) components.push('handbook-review');
 const dependencies = pending.has(move.id)?components.filter(capability=>rules[capability]?.[1]!=='available'):[];
 return {
  id:move.id,name:move.name,path:compiledDirectMoves[move.id]?'compiled-direct':compiledAreaMoves[move.id]?'compiled-area':compiledReactionMoves[move.id]?'compiled-reaction':registered.has(move.id)?'shared-or-custom':'pending',
  starterPriority:priorStarterPriority.get(move.id)??starterMoves.has(move.id),
  sourceHash,
  components,
  ...(/reaction/i.test(source.move_time)?{reactionWindows:Object.entries(reactionWindows).filter(([,pattern])=>pattern.test(normalize(source.description))).map(([window])=>window)}:{}),
  ...(pending.has(move.id)?{candidateDependencies:dependencies,review:'whole-description-required'}:{verification:verified?'original-handbook-pokemon-only':'automated-execution'}),
 };
});
const ranks = Object.entries(rules).filter(([, [, state]])=>state!=='available').map(([capability, [, state]])=>{
 const applicable = catalog.filter(move=>move.candidateDependencies?.includes(capability));
 return {
  capability,state,
  affectedMoves:applicable.length,
  possibleSingleDependencyMoves:applicable.filter(move=>move.candidateDependencies.length===1).length,
  pendingStarters:applicable.filter(move=>move.starterPriority).length,
 };
}).filter(row=>row.affectedMoves).sort((a,b)=>b.possibleSingleDependencyMoves-a.possibleSingleDependencyMoves||b.affectedMoves-a.affectedMoves||a.capability.localeCompare(b.capability));
const verifiedCount=catalog.filter(move=>move.verification==='original-handbook-pokemon-only').length;
const out = {
 source:'public/data/move_list.json',
 counts:{catalog:catalog.length,automatedExecution:registered.size,pending:pending.size,starterPending:starterMoves.size,handbookVerifiedPokemonOnly:verifiedCount,executableAwaitingParityReview:registered.size-verifiedCount},
 rankingNote:'Pattern-based estimates for triage. Possible single-dependency moves are candidates for review before claiming an unlock. Non-detected dependencies and cross-cutting cost can change the order.',
 capabilities:ranks,
};
const destination = path.join(__dirname,'../docs/implementation/move-capability-audit.json');
const header=JSON.stringify(out,null,2).slice(0,-2);
const serialized=header+',\n  "catalog": [\n'+catalog.map(move=>'    '+JSON.stringify(move)).join(',\n')+'\n  ]\n}\n';
if (process.argv.includes('--write')) fs.writeFileSync(destination,serialized);
else if (process.argv.includes('--check')) assert.equal(fs.readFileSync(destination,'utf8'),serialized,'Capability audit is stale');
console.log(out.counts);
console.table(ranks.slice(0,15));
