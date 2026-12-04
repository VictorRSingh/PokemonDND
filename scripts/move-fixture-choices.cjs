// Valid setup for newly registered moves that require explicit choices, learned moves or rules.
// The original default fixtures for other move IDs remain unchanged.
'use strict';
function setup(id,spec){
 if(['conversion','amnesia','tickle'].includes(id))spec.a.moves=[...spec.a.moves,{id:'tackle',pp:10}];
 if(['entrainment','role-play','skill-swap'].includes(id)){spec.a={...spec.a,species:'bulbasaur',ability:'overgrow'};spec.b={...spec.b,species:'squirtle',ability:'torrent'};}
 if(['electric-terrain','misty-terrain','psychic-terrain','rototiller','grassy-terrain'].includes(id))spec.rules={...spec.rules,terrain:true};
 if(id==='helping-hand'){spec.extra=[{id:'c',side:0,spec:{position:{x:-5,y:0,elevation:0}}}];spec.initiative=[20,2,1];}
 if(['copycat','mirror-move','instruct'].includes(id))spec.b.moves=['tackle'];
 if(id==='sleep-talk'){spec.a.moves=['sleep-talk','tackle'];spec.a.volatile=[{kind:'asleep',sourceId:'b',appliedRound:1,remainingRounds:3}];}
 if(id==='mimic')spec.b.moves=['tackle'];
 if(id==='conversion-2')spec.b.moves=['tackle'];
 if(id==='psycho-shift')spec.a.nonvolatile={kind:'burned',sourceId:'b',appliedRound:1};
 if(id==='nightmare')spec.b.volatile=[{kind:'asleep',sourceId:'a',appliedRound:1,remainingRounds:3}];
 if(id==='burn-up')spec.a.species='charmander';
 if(id==='judgment')spec.a.heldItemId='flame-plate';
 if(id==='techno-blast')spec.a.heldItemId='shock-drive';
 if(id==='natural-gift')spec.a.heldItemId='oran-berry';
 if(id==='fling')spec.a.heldItemId='potion';
 if(id==='recycle'){spec.a.moves=[...spec.a.moves,'bug-bite'];spec.b.heldItemId='oran-berry';}
 if(id==='assist'){spec.extra=[{id:'c',side:0,spec:{moves:['tackle'],position:{x:0,y:5,elevation:0}}}];spec.initiative=[20,2,1];}
 if(id==='bestow'){spec.a.heldItemId='fixture-item';spec.extra=[{id:'c',side:0,spec:{position:{x:-5,y:0,elevation:0}}}];spec.initiative=[20,2,1];}
 return spec;
}
function choices(id){return id==='assist'?{targetId:'c'}:id==='nature-power'?{buffChoice:'cave'}: id==='mimic'?{buffChoice:'tackle'}: id==='helping-hand'?{targetId:'c'}: id==='teleport'?{areaPoint:{x:0,y:5,elevation:0}}:id==='splash'?{areaPoint:{x:0,y:0,elevation:50}}: id==='smokescreen'?{areaPoint:{x:5,y:0,elevation:0},buffChoice:'east'}: id==='conversion-2'?{defensiveTypeChoice:'ghost'}: id==='bestow'?{targetId:'c'}:['power-split','power-swap'].includes(id)?{buffChoice:'str'}:id==='flying-press'?{damageTypeChoice:'fighting'}:id==='conversion'||id==='camouflage'?{defensiveTypeChoice:'normal'}:id==='amnesia'?{buffChoice:'tackle'}:{}}
function steps(id){return id==='recycle'?[{command:{action:'attack',actorId:'a',targetId:'b',moveId:'bug-bite'},policy:'hit'},{command:{action:'end-turn',actorId:'a'},policy:'seeded'},{command:{action:'end-turn',actorId:'b'},policy:'seeded'}]:['copycat','mirror-move','instruct'].includes(id)?[{command:{action:'end-turn',actorId:'a'},policy:'seeded'},{command:{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},faces:[19,6]},{command:{action:'end-turn',actorId:'b'},policy:'seeded'}]: id==='conversion-2'?[{command:{action:'end-turn',actorId:'a'},policy:'seeded'},{command:{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},faces:[19,6]},{command:{action:'end-turn',actorId:'b'},policy:'seeded'}]: id==='tickle'?[{command:{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},policy:'seeded'}]:[]}
module.exports={setup,choices,steps};
