import type {GameDataRegistry} from '../data/registry';
/** Handbook p.4: unevolved species with SR <= 1/2; use the canonical evolution graph. */
export function eligibleStoryStarters(registry:GameDataRegistry){
 const evolved=new Set(registry.species.flatMap(s=>s.evolutions.map(e=>e.targetSpeciesId)));
 return registry.species.filter(s=>s.speciesRating<=0.5&&s.baseLevel===1&&!evolved.has(s.id));
}
