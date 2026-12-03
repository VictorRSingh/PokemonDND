// Accept complete reaction descriptions from the original handbook.
const clean=text=>String(text??'').replace(/\s+/g,' ').trim();

function inferReaction(move){
 if(clean(move.move_time)!=='1 reaction'||clean(move.duration)!=='Instantaneous'||clean(move.higher_levels))return;
 const text=clean(move.description),range=clean(move.range);
 if(range==='Self'&&/^You let out a stunning roar that intimidates a target\. When targeted by an attack, use this reaction to impose disadvantage on the attack roll\.$/i.test(text)){
  return {stage:'before-attack-roll',target:'self',range:0,effect:'disadvantage'};
 }
 const allyRange=range.match(/^(\d+)ft$/i);
 if(allyRange&&/^You quickly widen your eyes in an attempt to charm a creature, decreasing their will to fight\. When you or an ally in range are targeted by a Move that requires an attack roll, you may use a reaction to impose disadvantage on the roll\.$/i.test(text)){
  return {stage:'before-attack-roll',target:'ally',range:Number(allyRange[1]),effect:'disadvantage'};
 }
}

module.exports={inferReaction};
