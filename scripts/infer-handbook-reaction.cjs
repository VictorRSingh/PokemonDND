// Accept complete reaction descriptions from the original handbook.
const clean=text=>String(text??'').replace(/\s+/g,' ').trim();

function inferReaction(move){
 if(clean(move.move_time)!=='1 reaction'||clean(move.duration)!=='Instantaneous')return;
 const text=clean(move.description),range=clean(move.range);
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
 if(tiers)return;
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
