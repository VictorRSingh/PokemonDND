// Conservative grammar for complete original-handbook cone saving-throw descriptions.
// Each sentence must match. Unrecognized effects stay in the manual review queue.
const clean=text=>String(text??'').replace(/\s+/g,' ').trim();
const openings=new Set([
 'create a stream of hot acid',
 'release a powerful breath of energy',
 'shoot a concentrated gout of flame',
 'exhale a wave of hot breath',
 'shoot out a cone of intensely hot steam from your body, immersing creatures in range',
 'create a powerful wave that crashes down on creatures',
]);

const main=/^(?:Creatures|Any creature|All targets) (?:caught in the (?:cone|blast|area)|in the area) must (?:succeed on|make) a (DEX|CON|WIS|CHA|STR|INT) sav(?:e|ing throw)(?: against your Move DC)?, taking (\d+d\d+) \+ MOVE (\w+) damage( and falling prone)? on (?:a )?fail(?:ure)?,? (?:and|or) half(?: as much| damage)( without falling prone)? on a (?:success|save)\.$/i;
const margin=/^(?:If (?:a|the) (?:creature|target) fails the save by (\d+) or more, it (?:is|becomes)|Any creature that fails the save by (\d+) or more becomes) (burned|paralyzed|frozen|poisoned)\.$/i;
const scaling=/^The damage dice roll for this move changes to (\d+d\d+) at level 5, (\d+d\d+) at level 10, and (\d+d\d+) at level 17\.?$/i;

function inferCone(move){
 const range=clean(move.range).match(/^Self \((\d+)ft cone\)$/i);
 if(!range||clean(move.move_time)!=='1 action'||clean(move.duration)!=='Instantaneous')return;
 const description=clean(move.description).replace(/ft\. cone/g,'ft cone');
 const sentences=description.match(/[^.]+\./g)?.map(clean)??[];
 if(sentences.length<2||sentences.length>3||sentences.join(' ')!==description)return;
 const opening=sentences[0].match(/^You (.+?)(?: in (?:an?) (\d+)\s*(?:foot|ft) cone(?:, centered on you)?)?\.$/);
 if(!opening||!openings.has(opening[1])||(opening[2]&&opening[2]!==range[1]))return;
 const effect=sentences[1].match(main), tiers=clean(move.higher_levels).match(scaling);
 if(!effect||!tiers||effect[3].toLowerCase()!==clean(move.type).toLowerCase()||Boolean(effect[4])!==Boolean(effect[5]))return;
 const rider=sentences[2]?.match(margin);
 if(sentences[2]&&(!rider||effect[4]))return;
 return {
  radius:Number(range[1]),type:effect[3].toLowerCase(),pointRange:Number(range[1]),cone:true,
  ability:effect[1].toLowerCase(),half:true,
  ...(effect[4]?{status:'prone'}:{}),
  ...(rider?{status:rider[3],margin:Number(rider[1]??rider[2])}:{}),
  dice:[effect[2],...tiers.slice(1)],
 };
}

module.exports={inferCone};
