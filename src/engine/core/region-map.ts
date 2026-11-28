export type RegionLocation = { key:string; name:string; description:string; visited:boolean };
export type RegionConnection = { key:string; origin:string; destination:string };
export type RegionNodeState = 'current'|'reachable'|'unreachable'|'undiscovered';
export type RegionMap = {
  entry:string;
  nodes:{ id:string; name:string; description:string; state:RegionNodeState; connectionId?:string }[];
  routes:{ from:string; to:string; frontier:boolean }[];
};

export function projectRegionMap(entry:string,current:string,locations:RegionLocation[],edges:RegionConnection[]):RegionMap {
  const visited = new Set(locations.filter(location=>location.visited).map(location=>location.key));
  const discovered = new Set([...visited,current]);
  const outgoing = new Map<string,string>();
  for(const edge of edges){
    if(edge.origin===current)outgoing.set(edge.destination,edge.key);
    if(visited.has(edge.origin)||edge.origin===current)discovered.add(edge.destination);
  }
  const nodes:RegionMap['nodes']=locations.filter(location=>discovered.has(location.key)).map(location=>{
    const connectionId=outgoing.get(location.key);
    return {id:location.key,name:location.name,description:location.description,connectionId,
      state:location.key===current?'current':connectionId?'reachable':'unreachable'};
  });
  const routes:RegionMap['routes']=[];
  const frontier=new Map<string,string>();
  for(const edge of edges){
    if(!discovered.has(edge.origin))continue;
    if(discovered.has(edge.destination)){
      routes.push({from:edge.origin,to:edge.destination,frontier:false});
      continue;
    }
    let id=frontier.get(edge.destination);
    if(!id){
      id='?'+(frontier.size+1);
      frontier.set(edge.destination,id);
      nodes.push({id,name:'Uncharted location '+frontier.size,description:'Explore a connected location to learn more.',state:'undiscovered'});
    }
    routes.push({from:edge.origin,to:id,frontier:true});
  }
  return {entry,nodes,routes};
}
