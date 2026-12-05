// Accept complete reaction descriptions from the original handbook.
const clean=text=>String(text??'').replace(/\s+/g,' ').trim();

function inferReaction(move){
 if(move.name==='Shell Trap'&&clean(move.move_time)==='1 bonus action'&&clean(move.description).includes('Only one trap may be set at a time.'))return {stage:'after-attack-roll',target:'self',range:0,effect:'detonate-shell-trap',type:'fire',dice:['1d10','5d6','4d12','8d8']};
 if(clean(move.move_time)!=='1 reaction'||clean(move.duration).toLowerCase()!=='instantaneous')return;
 const text=clean(move.description),range=clean(move.range);
 if(move.name==='Attract'&&range==='Self'&&clean(move.move_power)==='CHA'&&clean(move.pp)==='5'&&!clean(move.higher_levels)
   &&/^As a reaction, when dealt damage by an attack, you may force the attacker to make a CHA save against your Move DC\. On a fail, the creature must roll the damage again and use the lower result\.$/.test(text))
  return {stage:'before-attack-damage',target:'self',range:0,effect:'damage-reroll',ability:'cha'};
 if(move.name==='Grudge'&&range==='50ft'&&clean(move.move_power)==='WIS/CHA'&&clean(move.pp)==='3'&&!clean(move.higher_levels)
   &&/^When you take damage from a move that reduces you to zero hit points, you may use your reaction to force the attacker to make a WIS saving throw against your Move DC\. On a failure, all PP from the move that caused you to faint is depleted\s+\.$/.test(text))
  return {stage:'before-attack-damage',target:'self-range',range:50,effect:'deplete-attacking-move-pp',ability:'wis'};
 if(move.name==='Metal Burst'&&range==='Melee'&&clean(move.move_power)==='STR/DEX'&&clean(move.pp)==='3'&&!clean(move.higher_levels)
   &&/^You lash out in retaliation with a bust of harsh metal shards\. As a reaction, when you are hit with a melee attack that deals damage, make a melee attack roll against your attacker, with disadvantage\. On a hit, deal the same amount of steel type damage back at your attacker \(maximum of 5x your current level\)\.$/.test(text))
  return {stage:'before-attack-damage',target:'self',range:0,effect:'damage-retaliation',attack:'melee',type:'steel',disadvantage:true,maximumLevelMultiplier:5};
 if(move.name==='Encore'&&range==='100ft'&&clean(move.move_power)==='WIS/CHA'&&clean(move.pp)==='3'&&text==='After being targeted by a move, force a creature to make a WIS save against your Move DC as a reaction. On a fail, the target can only use the move that targeted you for its next turn. level 17.'&&clean(move.higher_levels)==='The number of turns the creature must use the move increases to 2 turns at level 10 and 3 turns at')
  return {stage:'before-move-effect',target:'self-range',range:100,effect:'encore-lock',ability:'wis',turns:[1,1,2,3]};
 if(move.name==='Revenge'&&range==='Melee'&&clean(move.move_power)==='STR/DEX'&&clean(move.pp)==='3'&&text.includes('same amount of fighting type damage back at your attacker (maximum of 5x your current level)'))
  return {stage:'before-attack-damage',target:'self',range:0,effect:'damage-retaliation',attack:'melee',type:'fighting',disadvantage:true,maximumLevelMultiplier:5};
 if(move.name==='Mirror Coat'&&range==='40ft'&&clean(move.pp)==='3'&&text.includes('If this causes the damage to fall below zero')&&clean(move.higher_levels)==='The damage dice roll for this move changes to 1d12 at level 5, 2d8 at level 10, and 4d6 at level 17.')
  return {stage:'before-attack-damage',target:'self-range',range:40,effect:'deflect-damage',attack:'ranged',type:'psychic',dice:['1d6','1d12','2d8','4d6']};
 if(move.name==='Hold Hands'&&range==='Melee'&&clean(move.pp)==='20'&&text.includes('add +1 to its attack rolls')&&text.includes('add +1 to its AC'))
  return {stage:'before-attack-roll',target:'ally',range:5,effect:'hold-hands'};
 if(move.name==='Electrify'&&range==='Melee'&&clean(move.pp)==='5'&&text.includes("attacking move's type is changed to electric"))
  return {stage:'after-attack-roll',target:'self',range:0,effect:'electrify',ability:'con'};
 if(move.name==='Powder'&&range==='30ft'&&clean(move.pp)==='5'&&text.includes('automatically deals 2d8 + MOVE typeless damage'))
  return {stage:'on-fire-activation',target:'any',range:30,effect:'powder',dice:['2d8','2d10','3d10','4d12']};
 if(move.name==='Wide Guard'&&range==='50ft'&&clean(move.pp)==='3'&&text.includes('damaging move that damages multiple allies'))
  return {stage:'before-area-damage',target:'ally',range:50,effect:'wide-guard',repeatThreshold:15};
 if(move.name==='Heal Block'&&range==='40ft'&&clean(move.pp)==='3'&&text.includes('preventing the recovery of health'))
  return {stage:'before-recovery',target:'any',range:40,effect:'heal-block'};
 if(move.name==='Magic Coat'&&range==='50ft'&&clean(move.pp)==='3'&&text.includes('also affected by the same condition'))
  return {stage:'after-status-application',target:'self-range',range:50,effect:'magic-coat'};
 if(move.name==='Strength Sap'&&range==='15ft'&&clean(move.pp)==='3'&&text.includes('negate the increase and convert it into healing energy'))
  return {stage:'before-stat-increase',target:'any',range:15,effect:'strength-sap',dice:['1d10','2d8','5d4','4d8']};
 if(move.name==='Block'&&range==='50ft'&&clean(move.pp)==='3'&&text.includes('attempts to flee or switch out'))
  return {stage:'before-switch',target:'any',range:50,effect:'block-switch'};
 if(move.name==='Pursuit'&&range==='40ft'&&clean(move.pp)==='3'&&text.includes('when a creature is fleeing or is switched out'))
  return {stage:'before-switch',target:'any',range:40,effect:'switch-attack',type:'dark',dice:['1d6','1d12','2d8','4d6']};
 if(move.name==='Spikes'&&range==='80ft'&&clean(move.pp)==='5'&&text.includes('ranged attack on the incoming creature'))
  return {stage:'after-switch',target:'any',range:80,effect:'switch-attack',type:'ground',dice:['1d6','1d10','2d8','5d4']};
 if(move.name==='Stealth Rock'&&range==='50ft'&&clean(move.pp)==='3'&&text.includes('rock damage to the incoming creature'))
  return {stage:'after-switch',target:'any',range:50,effect:'switch-attack',type:'rock',dice:['1d8','1d12','2d8','4d6']};
 if(move.name==='Sticky Web'&&range==='50ft'&&clean(move.pp)==='3'&&text.includes('beginning of each of its turns to escape the web'))
  return {stage:'after-switch',target:'any',range:50,effect:'switch-restrain',type:'bug'};
 if(move.name==='Toxic Spikes'&&range==='50ft'&&clean(move.pp)==='3'&&text.includes('becoming poisoned on a failure'))
  return {stage:'after-switch',target:'any',range:50,effect:'switch-status',type:'poison',ability:'con'};
 if(move.name==='Captivate'&&range==='40ft'&&clean(move.pp)==='3'&&text.includes('opposite gender'))return {stage:'after-attack-roll',target:'self-range',range:40,effect:'captivate',ability:'cha'};
 if(move.name==='Me First'&&range==='40ft'&&clean(move.pp)==='3'&&text.includes('copy the target'))return {stage:'before-move-effect',target:'self-range',range:40,effect:'copy-before-attack'};
 if(move.name==='Retaliate'&&range==='Melee'&&clean(move.pp)==='3'&&text.includes('causes an ally to faint'))return {stage:'after-faint',target:'ally',range:0,effect:'retaliate',type:'normal',dice:['1d12','2d8','2d12','6d6']};
 if(move.name==='Snatch'&&range==='30ft'&&clean(move.pp)==='5'&&text.includes('gain the positive effect'))return {stage:'self-positive-effect',target:'any',range:30,effect:'snatch',ability:'wis'};
 if(move.name==='Sketch'&&range==='Self'&&clean(move.pp)==='1'&&text.includes('Legendary-only'))return {stage:'activation',target:'any',range:0,effect:'sketch'};
 const suckerTiers=clean(move.higher_levels).match(/^The damage dice roll for this move changes to (1d12) at level 5, (2d8) at level 10, and (4d6) at level 17\.$/i);
 if(move.name==='Sucker Punch'&&range==='Melee'&&clean(move.move_power)==='STR/DEX'&&clean(move.pp)==='3'&&suckerTiers&&text==='You lay in a quick punch before a creature has a chance to attack. When targeted by a melee attack, you may use your reaction to attempt to strike a creature before its attack is rolled. Make a melee attack, dealing 1d6 + MOVE dark damage on a hit.')
  return {stage:'before-attack-roll',target:'self',range:0,effect:'preemptive-attack',type:'dark',dice:['1d6',...suckerTiers.slice(1)]};
 const counterTiers=clean(move.higher_levels).match(/^The damage dice roll for this move changes to (1d6) at level 5, (1d8) at level 10, and (2d6) at level 17\.$/i);
 if(move.name==='Counter'&&range==='Melee'&&clean(move.move_power)==='DEX/STR'&&clean(move.pp)==='5'&&counterTiers&&/^When you are hit by a melee attack, you can use your reaction to make a melee attack of opportunity against the creature, doing 1d4 \+ MOVE fighting damage on a successful hit\.$/.test(text))
  return {stage:'after-attack-roll',target:'self',range:0,effect:'counterattack',attack:'melee',opportunity:true,type:'fighting',dice:['1d4',...counterTiers.slice(1)]};
 const struggleTiers=clean(move.higher_levels).match(/^The damage dice roll for this move changes to (1d10) at level 5, (2d8) at level 10, and (5d4) at level 17\.$/i);
 if(move.name==='Struggle Bug'&&range==='Melee'&&clean(move.move_power)==='STR/DEX'&&clean(move.pp)==='3'&&struggleTiers&&/^You resist an attack, fighting back against a creature\. When hit by a melee attack, you may use a reaction to immediately retaliate with an attack roll of your own, dealing 1d6 \+ MOVE bug damage on a hit\.$/.test(text))
  return {stage:'after-attack-roll',target:'self',range:0,effect:'counterattack',attack:'melee',type:'bug',dice:['1d6',...struggleTiers.slice(1)]};
 if(move.name==='Crafty Shield'&&range==='5ft'&&clean(move.move_power)==='None'&&clean(move.pp)==='3'&&!clean(move.higher_levels)&&/^You summon forth a mysterious power that blocks an incoming status condition\. When you or an ally within 5 feet of you are subject to a status condition from a move, you may use your reaction to nullify the condition\.$/.test(text))
  return {stage:'before-status-application',target:'ally',range:5,effect:'cancel-status'};
 if(move.name==='Spore'&&range==='Melee'&&clean(move.move_power)==='DEX/CON'&&clean(move.pp)==='3'&&!clean(move.higher_levels)
   &&/^When you are targeted by a melee attack, you can use your reaction to release a spore that attempts to put your attacker to sleep\. The creature must make a WIS save against your Move DC, falling asleep on a fail\.$/.test(text)){
  return {stage:'before-attack-roll',target:'self',range:0,effect:'status-reaction',ability:'wis',status:'asleep'};
 }
 if(move.name==='Stun Spore'&&range==='Melee'&&clean(move.move_power)==='CON'&&clean(move.pp)==='3'&&!clean(move.higher_levels)
   &&text.startsWith('When you are subject to a melee attack, you can use your reaction to release a spore that attempts to stun your attacker.')
   &&text.endsWith('The creature must make a CON save against your Move DC, becoming paralyzed on a fail.')){
  return {stage:'before-attack-roll',target:'self',range:0,effect:'status-reaction',ability:'con',status:'paralyzed'};
 }
 const tiers=clean(move.higher_levels);
 if(range==='Self'&&clean(move.move_power)==='None'&&clean(move.pp)==='3'){
  if(!tiers&&/^When a creature scores a critical hit on you, you may use your reaction to quickly recite a magical incantation that treats the attack like a normal hit, preventing the extra damage\.$/.test(text)){
   return {stage:'after-attack-roll',target:'self',range:0,effect:'normal-hit'};
  }
  if(/^When subject to a melee or ranged attack, you can spend your reaction to increase your AC by \+2 if it would cause the attack to miss\.$/.test(text)
    &&tiers==='Increase your AC by +3 at level 10 and above.'){
   return {stage:'after-attack-roll',target:'self',range:0,effect:'raise-ac',bonus:2,tierLevel:10,tierBonus:3};
  }
 }
 if(range==='30ft'&&clean(move.pp)==='3'){
  if(clean(move.move_power)==='WIS'&&/^When hit with an attack, you can spend a reaction to attempt to drain the attacker[’']s PP, if they are in range\. Force the attacker to make a WIS save against your Move DC\. On a fail, roll a d4\. The PP of the move that attacked you is decreased by that number\.$/.test(text)&&tiers==='PP is drained by 1d6 at level 5, 1d8 at level 10, and 1d10 at level 17.'){
   return {stage:'after-attack-roll',target:'self',range:30,effect:'drain-pp',sides:[4,6,8,10]};
  }
  if(clean(move.move_power)==='DEX/WIS'&&!tiers&&/^You send a dark energy to torment a creature in range that attacks you\. When hit by a melee or ranged attack, force the target to make a WIS saving throw against your Move DC\. On a failure, the target cannot use the same move that hit you on its next turn\.$/.test(text)){
   return {stage:'after-attack-roll',target:'self',range:30,effect:'restrict-next-move'};
  }
 }
 if(tiers)return;
 if(clean(move.move_power)==='None'&&clean(move.pp)==='3'){
  if(range==='Self'&&/^Your body is cloaked with a protective shield that negates all damage to you\. When targeted by an attack, you may automatically avoid taking damage from this attack and any other damaging move until the beginning of your next turn\. On future instances of this move in the same combat, you must roll higher than a 15 on a d20 roll for the reaction to be successful\.$/.test(text)){
   return {stage:'before-attack-roll',target:'self',range:0,effect:'persistent-shield',repeatThreshold:15};
  }
  if(range==='30ft'&&/^You have the ability to rush to the aid of an ally at the start of combat\. If an ally in range \(or you\) is attacked on the very first turn of the very first round of combat, you may use your reaction to negate any damage dealt\.$/.test(text)){
   return {stage:'before-attack-roll',target:'ally',range:30,effect:'opening-guard'};
  }
  if(range==='Self'&&/^You sense incoming danger and are able to quickly create a barrier to avoid it\. When targeted by an attack, you may automatically avoid taking damage on the first instance of this reaction\. If Baneful Bunker was successful in avoiding a melee attack, the attacker becomes poisoned\. On future instances of this move in the same combat, you must roll higher than a 15 on a d20 roll for the reaction to be successful\.$/.test(text)){
   return {stage:'before-attack-roll',target:'self',range:0,effect:'poison-shield',repeatThreshold:15};
  }
  if(range==='Melee'&&/^You quickly raise a spiked shield to protect yourself from damage\. When you are hit by a melee attack, use your reaction to ignore damage, dealing grass damage equal to your proficiency modifier to the attacker instead\. On future instances of this reaction in the same combat, you must roll higher than a 15 on a d20 roll for the reaction to be successful\.$/.test(text)){
   return {stage:'after-attack-roll',target:'self',range:0,effect:'grass-shield',repeatThreshold:15};
  }
 }
 const screen=text.match(/^When you are subject to a (melee|ranged) attack, use your reaction to take half the damage dealt\.$/i);
 if(range==='Self'&&clean(move.move_power)==='None'&&clean(move.pp)==='3'&&screen){
  return {stage:'before-attack-damage',target:'self',range:0,effect:'half-damage',attack:screen[1].toLowerCase()};
 }
 if(range==='Self'&&clean(move.move_power)==='None'&&clean(move.pp)==='3'
   &&/^(?:You|ou) sense incoming danger and are able to quickly avoid it\. (?:When|hen) targeted by a move, or forced to make a saving throw, you may automatically avoid the damage\/effects on the first instance of this reaction\. On future instances of this move in the same combat, you must roll higher than a 15 on a d20 roll for the reaction to be successful\.$/.test(text)){
  return {stage:'before-move-effect',target:'self',range:0,effect:'avoid',repeatThreshold:15};
 }
 if(range==='Self'&&clean(move.move_power)==='None'&&clean(move.pp)==='3'
   &&/^When damaged by an attack that would otherwise cause you to faint, you may instead fall to 1HP on the first instance of this reaction\. On future instances of this move in the same combat, you must roll higher than a 15 on a d20 roll for the reaction to be successful\.$/.test(text)){
  return {stage:'before-attack-damage',target:'self',range:0,effect:'endure',repeatThreshold:15};
 }
 if(range==='Self'&&/^You let out a stunning roar that intimidates a target\. When targeted by an attack, use this reaction to impose disadvantage on the attack roll\.$/i.test(text)){
  return {stage:'before-attack-roll',target:'self',range:0,effect:'disadvantage'};
 }
 const allyRange=range.match(/^(\d+)ft$/i);
 if(allyRange&&/^You quickly widen your eyes in an attempt to charm a creature, decreasing their will to fight\. When you or an ally in range are targeted by a Move that requires an attack roll, you may use a reaction to impose disadvantage on the roll\.$/i.test(text)){
  return {stage:'before-attack-roll',target:'ally',range:Number(allyRange[1]),effect:'disadvantage'};
 }
}

module.exports={inferReaction};
