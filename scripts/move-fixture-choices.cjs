// Valid setup for newly registered moves that require explicit choices, learned moves or rules.
// The original default fixtures for other move IDs remain unchanged.
'use strict';
function setup(id,spec){
 if(['conversion','amnesia','tickle'].includes(id))spec.a.moves=[...spec.a.moves,{id:'tackle',pp:10}];
 if(['entrainment','role-play','skill-swap'].includes(id)){spec.a={...spec.a,species:'bulbasaur',ability:'overgrow'};spec.b={...spec.b,species:'squirtle',ability:'torrent'};}
 if(['electric-terrain','misty-terrain','psychic-terrain','rototiller','grassy-terrain'].includes(id))spec.rules={...spec.rules,terrain:true};
 return spec;
}
function choices(id){return ['power-split','power-swap'].includes(id)?{buffChoice:'str'}:id==='flying-press'?{damageTypeChoice:'fighting'}:id==='conversion'||id==='camouflage'?{defensiveTypeChoice:'normal'}:id==='amnesia'?{buffChoice:'tackle'}:{}}
function steps(id){return id==='tickle'?[{command:{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},policy:'seeded'}]:[]}
module.exports={setup,choices,steps};
