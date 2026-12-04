// Compile explicit reviews and complete descriptions covered by a narrow grammar.
const {inferCone}=require('./infer-handbook-area.cjs');
const {inferReaction}=require('./infer-handbook-reaction.cjs');
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=read('public/data/move_list.json');
const manifest=read('docs/implementation/reviewed-direct-moves.json');
const digest=x=>crypto.createHash('sha256').update(JSON.stringify([x.name,x.type,x.move_power,x.move_time,x.duration,x.range,x.description,x.higher_levels])).digest('hex');
const idOf=x=>x.name.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const normalize=x=>String(x??'').replace(/\s+/g,' ').trim();
const validTypes=new Set('normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy'.split(' '));
function compile(x,review){
 if(digest(x)!==review.sourceHash)throw Error('Source changed: '+x.name);
 if(review.loyaltyBonus){
  const below=review.loyaltyBonus==='negative';
  const phrase=below?/equal to the number of levels you are below zero on the Loyalty Chart\./i:/equal to the number of levels you are above zero on the Loyalty Chart\./i;
  const base=normalize(x.description).match(/doing (\d+d\d+) \+ MOVE(?: normal)?(?: damage)? on a hit\./i);
  const tiers=normalize(x.higher_levels).match(/^The damage dice roll for this move changes to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17\.$/i);
  if(!['Return','Frustration'].includes(x.name)||!phrase.test(x.description)||!base||!tiers||normalize(x.range)!=='Melee'||normalize(x.move_time)!=='1 action'||normalize(x.duration)!=='Instantaneous'||normalize(x.type)!=='Normal')throw Error('Unsupported loyalty attack: '+x.name);
  return {range:5,type:'normal',dice:[base[1],...tiers.slice(1)],loyaltyBonus:review.loyaltyBonus};
 }
 const range=normalize(x.range),d=normalize(x.description),higher=normalize(x.higher_levels);
 if(review.beakBlast){
  const tiers=higher.match(/changes to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17/i);
  if(x.name!=='Beak Blast'||normalize(x.type)!=='Flying'||range!=='Melee'||normalize(x.move_time)!=='1 action'||normalize(x.duration)!=='Instantaneous'||!/^You heat up your beak and strike out at a target\. When you activate this move, you spend your action to charge up your beak\. If you are hit with a melee attack before the action of your next turn, the target is burned\. On your next turn, spend an action to make a melee attack on a creature, dealing 3d8 \+ MOVE flying damage on a hit\.$/i.test(d)||!tiers||review.beakBlast!==true)throw Error('Unsupported Beak Blast source: '+x.name);
  return {range:5,type:'flying',dice:['3d8',...tiers.slice(1)],charge:true};
 }
 const matchText=review.reconciledTiers?d.replace(/ground 4d12 at level 17\.$/i,'ground damage on a hit.'):d;
 const match=[...matchText.matchAll(review.noMoveBonus?/([0-9]+d[0-9]+)\s+(\w+)\s+damage/gi:/(\d+d\d+)\s*\+\s*MOVE\s+(\w+)\s+damage/gi)];
 const scales=review.scaling==='single-die-tier'?higher.match(/^The damage dice changes to a (d\d+) at level 5, a (d\d+) at level 10, and a (d\d+) at level 17\.?$/i):higher.match(/^The damage dice rolls? for this move changes? to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17\.?$/i);
 let tiers=scales?.slice(1);
 if(review.reconciledTiers){
  const stated=higher.match(/The damage dice roll for this move changes to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and$/i);
  if(x.name!=='High Horsepower'||review.reconciledTiers.join(',')!=='2d10,3d10,4d12'||!stated||stated[1]!==review.reconciledTiers[0]||stated[2]!==review.reconciledTiers[1]||!d.endsWith('ground 4d12 at level 17.')||!new RegExp('\\b'+review.reconciledTiers[2]+' at level 17\\b','i').test(d))throw Error('Unsupported reconciled damage tiers: '+x.name);
  tiers=review.reconciledTiers;
 }
 const type=normalize(x.type).toLowerCase();
 if(review.flyingPress){
  const base=d.match(/dealing (\d+d\d+) \+ MOVE flying OR fighting damage/i),flyingTiers=higher.match(/^The damage dice roll for this move changes to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17\.$/i);
  if(x.name!=='Flying Press'||type!=='fighting'||normalize(x.range)!=='Melee'||normalize(x.move_time)!=='1 action'||normalize(x.duration)!=='Instantaneous'||!base||!flyingTiers)throw Error('Unsupported Flying Press source: '+x.name);
  return {range:5,type,dice:[base[1],...flyingTiers.slice(1)],flyingPress:true};
 }
 if(review.weatherBall){
  const base=d.match(/dealing (\d+d\d+) \+ MOVE damage of that type/i),weatherTiers=higher.match(/^The damage dice roll for this move changes to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17\.$/i);
  if(x.name!=='Weather Ball'||type!=='normal'||normalize(x.move_time)!=='1 action'||normalize(x.duration)!=='Instantaneous'||normalize(x.range)!=='30ft'||!base||!weatherTiers||!/Harsh Sunlight\|Fire/.test(d)||!/Rain\|Water/.test(d)||!/Sandstorm\|Rock/.test(d)||!/Hail or Snow\|Ice/.test(d)||!/Foggy or Cloudy\|Normal/.test(d))throw Error('Unsupported Weather Ball source: '+x.name);
  return {range:30,type,dice:[base[1],...weatherTiers.slice(1)],weatherBall:true};
 }
 if(review.charge){
  const base=d.match(/(\d+d\d+)\s*\+\s*MOVE\s+(\w+)\s+damage/i),chargedTiers=higher.match(/changes? to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17/i);
  if(!base||!chargedTiers||normalize(x.duration).toLowerCase()!=='1 round, concentration'||normalize(x.move_time)!==(review.chargeTiming??'1 action, charge')||!validTypes.has(type)||base[2].toLowerCase()!==type)throw Error('Unsupported charged direct attack: '+x.name);
  return {range:/^melee$/i.test(range)?5:parseInt(range,10),type,dice:[base[1],...chargedTiers.slice(1)],charge:true,...(review.approach?{approach:review.approach}:{}),...(review.save?{save:review.save}:{}),...(review.sunDoubleMove?{sunDoubleMove:true}:{}),...(review.status?{status:{kind:review.status,threshold:review.threshold}}:{})};
 }
 if(review.statusOnly){
  if(normalize(x.move_time)!=='1 action'||(normalize(x.duration)!=='Instantaneous'&&!(review.timedDuration&&normalize(x.duration)==='1 minute'))||!/^\d+ft$/.test(range)||higher||match.length||!validTypes.has(type)||review.threshold!==1||(!['confused','burned','ability-suppression'].includes(review.status)&&review.binding!=='toxic-thread'))throw Error('Unsupported status-only attack: '+x.name);
  return {range:parseInt(range,10),type,dice:[],statusOnly:true,...(review.binding?{binding:review.binding}:{status:{kind:review.status,threshold:1}})};
 }
 if(review.damageFormula){
  if(normalize(x.move_time)!=='1 action'||normalize(x.duration)!=='Instantaneous'||!validTypes.has(type))throw Error('Unsupported formula attack: '+x.name);
  if(review.damageFormula==='actor-hp'){
   if(range!=='30ft'||type!=='fighting'||higher||x.name!=='Final Gambit')throw Error('Unsupported actor-HP formula');
   return {range:30,type,dice:[],damageFormula:'actor-hp',save:{ability:'con',kind:'none',mode:'damage'}};
  }
  if(review.damageFormula==='target-level'){
   if(range!=='Melee'||type!=='fighting'||higher||review.crit!==19||!/fighting damage equal to the target.s level on a hit, double on a critical hit\. Seismic Toss results in a critical hit on 19s and 20s\./i.test(d))throw Error('Unsupported target-level formula: '+x.name);
   return {range:5,type,dice:[],damageFormula:review.damageFormula,criticalThreshold:review.crit};
  }
  if(review.damageFormula==='user-level-dice'){
   const base=d.match(/ghost damage is equal to (\d+d\d+) \+ the user.s level\./i);
   const partial=higher.match(/^The damage dice roll for this move changes to (\d+d\d+)\+Level at level 5, (\d+d\d+)\+Level at level 10, and$/i);
   if(range!=='60ft'||type!=='ghost'||!base||!partial||review.reconciledTier17!=='4d4')throw Error('Unsupported user-level dice formula: '+x.name);
   return {range:60,type,dice:[base[1],partial[1],partial[2],review.reconciledTier17],damageFormula:review.damageFormula};
  }
  throw Error('Unknown damage formula: '+x.name);
 }
 if(review.itemEffect==='swap-on-hit'||review.itemEffect==='swap-on-failed-save'){
  if(range!=='Melee'||normalize(x.move_time)!=='1 action'||normalize(x.duration)!=='Instantaneous'||higher||match.length||!validTypes.has(type))throw Error('Unsupported item swap: '+x.name);
  return {range:5,type,dice:[],itemEffect:review.itemEffect};
 }
 const damageType=review.damageType??type;
 if(normalize(x.move_time)!==(review.charge?(review.chargeTiming??'1 action, charge'):review.bonusAction?'1 bonus action':review.recharge?'1 action, recharge':'1 action')||(normalize(x.duration)!=='Instantaneous'&&!review.charge&&!(((review.trap||review.timedDuration)&&normalize(x.duration)==='1 minute'||review.infestation&&normalize(x.duration)==='1d4 rounds')))||!(/^(Melee|\d+\s*(?:ft|feet))$/i.test(range))||(match.length!==1&&!((review.infestation||review.trap&&review.save)&&match.length===2&&match[0][1]===match[1][1]&&match[0][2].toLowerCase()===match[1][2].toLowerCase()))||!tiers||!validTypes.has(damageType)||match[0][2].toLowerCase()!==damageType)throw Error('Unsupported direct attack shape: '+x.name);
 return {range:/^melee$/i.test(range)?5:parseInt(range,10),type:damageType,dice:[match[0][1],...tiers.map(d=>d.startsWith('d')?'1'+d:d)],...Object.fromEntries(['charge','noMoveBonus','approach','ignoreDefense','bypassAvoidance','speedTier','selfEffect','randomStatus','wakeTarget','weatherRoll','sizeBonus','chain','stockpile','trap','repeat','rounds','proneThreshold','largeTargetDice','beforeTurnOnly','mudPenalty','itemEffect','repeatDamage','boostDice','push','recharge','damageHistory','allScoreRounds','requiresSleep','preserveSleep','thawUser','timedHit','timedThreshold','timedOnRoll','ppDamage','present','pollenPuff','petalDance','infestation','stormThrow','binding','multi','highHpProficiency','targetMovePower','doublePoison','freezeDry','ignoreAbilities','saveNoHalf'].filter(k=>review[k]!==undefined).map(k=>[k,review[k]])),...(review.guaranteed?{guaranteed:true}:{}),...(review.ignoreACBoosts?{ignoreACBoosts:true}:{}),...(review.allScoreBoost?{allScoreBoost:true}:{}),...(review.permanentPenalty?{permanentPenalty:review.permanentPenalty}:{}),...(review.nonlethal?{nonlethal:true}:{}),...(review.missDamage?{missDamage:review.missDamage}:{}),...(review.drain?{drain:review.drain}:{}),...(review.save?{save:review.save}:{}),...(review.nextRoll?{nextRoll:review.nextRoll,nextThreshold:review.nextThreshold}:{}),...(review.conditional?{conditional:review.conditional}:{}),...(review.recoil?{recoil:review.recoil}:{}),...(review.crit?{criticalThreshold:review.crit}:{}),...(review.status?{status:{kind:review.status,threshold:review.threshold,...(review.threshold17?{threshold17:review.threshold17}:{}),...(review.secondary?{secondary:review.secondary}:{})}}:{})};
}
const out={};
for(const [name,review] of Object.entries(manifest)){const x=raw.find(x=>x.name===name);if(!x)throw Error('Missing '+name);const id=idOf(x);if(out[id])throw Error('Duplicate '+id);out[id]=compile(x,review);}
const generated='// Generated by scripts/compile-handbook-moves.cjs. Do not edit by hand.\nexport const compiledDirectMoves = '+JSON.stringify(out,null,2)+' as const;\n';
const target=path.join(root,'src/engine/core/compiled-direct-moves.ts');
if(process.argv.includes('--write'))fs.writeFileSync(target,generated);
else if(!fs.existsSync(target)||fs.readFileSync(target,'utf8').replace(/\r\n/g,'\n')!==generated)throw Error('Generated moves stale; review source and run --write');
// Reviewed caster-centred area rules; fail closed on source changes.
const areaManifest=read('docs/implementation/reviewed-area-moves.json');
const areaOut={};
for(const [name,review] of Object.entries(areaManifest)){
 const x=raw.find(x=>x.name===name);if(!x||digest(x)!==review.sourceHash)throw Error('Area source changed: '+name);
 const line=review.line?normalize(x.range).match(/^Self\s*\((\d+)\s*ft line\)$/i):undefined;
 const cone=review.cone?normalize(x.range).match(/^Self\s*\((\d+)\s*ft cone\)$/i):undefined;
 const pointRange=review.line?line:review.cone?cone:review.point?normalize(x.range).match(/^(\d+)\s*ft$/i):undefined;
 const pointRadius=review.point?normalize(x.description).match(/(\d+)\s*(?:foot|ft) (?:radius|circle)|([0-9]+) feet of that point/i):undefined;
 const range=review.melee&&normalize(x.range)==='Melee'?[null,'5']:review.line?line:review.cone?cone:review.point?(pointRange&&pointRadius?pointRadius:null):normalize(x.range).match((review.sleepPool||review.casterRange)?/^(\d+)\s*ft$/i:/^Self\s*\((\d+)\s*ft circle\)$/i);
 if(!range||normalize(x.move_time)!==(review.charge?(review.chargeTiming??'1 action, charge'):review.recharge?'1 action, recharge':'1 action')||normalize(x.duration).toLowerCase()!==(review.charge?'1 round, concentration':review.cloud==='poison-gas'?'1 minute, concentration':review.cloud==='smog'?'1 round':review.sport?'1 minute':review.timedDuration??'instantaneous'))throw Error('Unsupported circle shape: '+name);
 const type=normalize(x.type).toLowerCase(),{sourceHash,point,line:directional,...rule}=review;
 const width=directional?normalize(x.description).match(/(\d+)\s*(?:feet|ft) wide/i):undefined;
 if(directional&&!width&&!review.perishSong)throw Error('Missing line width: '+name);
 let dice;
 if(rule.sleepPool){
  const base=normalize(x.description).match(/Roll (\d+d\d+); the total is how many hit points/i);
  const scales=normalize(x.higher_levels).match(/^The number of hit points affected changes to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17\.$/i);
  if(!base||!scales||normalize(x.move_power)!=='None')throw Error('Unsupported sleep pool: '+name);
  dice=[base[1],...scales.slice(1)];
 }else if(!rule.sport&&!rule.cure&&!rule.statusOnly&&!rule.explosion&&!rule.fixed){
  const base=normalize(x.description).match(/(\d+d\d+)\s*\+\s*MOVE\s+(\w+)\s+damage/i);
  const scales=normalize(x.higher_levels).match(/^The damage dice rolls? for this move changes? to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17\.?$/i);
  if(!base||!scales||base[2].toLowerCase()!==type)throw Error('Unsupported area damage: '+name);
  dice=[base[1],...scales.slice(1)];
 }
 areaOut[idOf(x)]={radius:Number(range[1]??range[2]),type,...(pointRange?{pointRange:Number(pointRange[1])}:{}),...(width?{lineWidth:Number(width[1])}:review.perishSong?{lineWidth:5}:{}),...rule,...(dice?{dice}:{})};
}
for(const source of raw){
 const id=idOf(source);
 if(areaOut[id])continue;
 const inferred=inferCone(source);
 if(inferred)areaOut[id]=inferred;
}
const areaGenerated='// Generated by scripts/compile-handbook-moves.cjs. Do not edit by hand.\nexport const compiledAreaMoves = '+JSON.stringify(areaOut,null,2)+' as const;\n';
const areaTarget=path.join(root,'src/engine/core/compiled-area-moves.ts');
if(process.argv.includes('--write'))fs.writeFileSync(areaTarget,areaGenerated);
else if(!fs.existsSync(areaTarget)||fs.readFileSync(areaTarget,'utf8').replace(/\r\n/g,'\n')!==areaGenerated)throw Error('Generated area moves stale');
console.log('Reviewed area moves:',Object.keys(areaOut).length);
const reactions={};
for(const source of raw){
 const rule=inferReaction(source);
 if(rule)reactions[idOf(source)]=rule;
}
const reactionOutput='// Generated by scripts/compile-handbook-moves.cjs. Do not edit by hand.\nexport const compiledReactionMoves = '+JSON.stringify(reactions,null,2)+' as const;\n';
const reactionTarget=path.join(root,'src/engine/core/compiled-reaction-moves.ts');
if(process.argv.includes('--write'))fs.writeFileSync(reactionTarget,reactionOutput);
else if(!fs.existsSync(reactionTarget)||fs.readFileSync(reactionTarget,'utf8').replace(/\r\n/g,'\n')!==reactionOutput)throw Error('Generated reaction moves stale');


const audit=read('docs/implementation/move-automation-audit.json'),pending=new Set(audit.pending.map(x=>x.name));
const groups={};
for(const x of raw.filter(x=>pending.has(x.name))){const d=normalize(x.description),range=normalize(x.range),timing=normalize(x.move_time),duration=normalize(x.duration);const family=timing.includes('reaction')?'reaction':timing.includes('charge')||timing.includes('recharge')?'charge/recharge':/circle|cone|line|sphere|radius|point within range/i.test(range+' '+d)?'area/geometry':/concentration/i.test(duration)?'concentration':/\bgrapple|restrain/i.test(d)?'grapple/restrain':/\b(?:save|saving throw)\b/i.test(d)?'saving throw':/\d+d\d+\s*\+\s*MOVE/i.test(d)?'direct damage / conditional':/heal|restore/i.test(d)?'healing':'other';(groups[family]??=[]).push({name:x.name,id:idOf(x),range,timing,duration,starter:audit.pending.find(y=>y.name===x.name)?.starterMove});}
if(process.argv.includes('--report'))fs.writeFileSync(path.join(root,'docs/implementation/move-family-queue.json'),JSON.stringify(groups,null,2)+'\n');
console.log('Reviewed direct moves:',Object.keys(out).length,'Pending family queue:',Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length])));
