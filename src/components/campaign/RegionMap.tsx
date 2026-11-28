import { useEffect, useRef, useState } from 'react';
import { GameButton } from '@/components/game/GameUI';
import type { RegionMap as RegionGraph, RegionNodeState } from '@/engine/core/region-map';

const stateLabel:Record<RegionNodeState,string> = {
  current:'Party here', reachable:'Reachable', unreachable:'No direct route', undiscovered:'Uncharted',
};

function layout(map:RegionGraph){
  const ranks=new Map([[map.entry,0]]);
  const queue=[map.entry];
  const neighbours=new Map<string,string[]>();
  for(const {from,to} of map.routes)neighbours.set(from,[...(neighbours.get(from)??[]),to]);
  for(const origin of queue){
    const nextRank=ranks.get(origin)!+1;
    for(const to of neighbours.get(origin)??[]){
      if(ranks.has(to))continue;
      ranks.set(to,nextRank);
      queue.push(to);
    }
  }
  const columns:RegionGraph['nodes'][]=[];
  for(const node of map.nodes){
    const column=ranks.get(node.id)??0;
    (columns[column]??=[]).push(node);
  }
  const rows=Math.max(1,...columns.map(column=>column.length));
  const width=Math.max(132,columns.length*108+24);
  const height=Math.max(150,rows*105+24);
  const points=new Map<string,{x:number;y:number}>();
  columns.forEach((column,index)=>column.forEach((node,row)=>points.set(node.id,{
    x:66+index*108,y:(height-(column.length-1)*105)/2+row*105,
  })));
  return {points,width,height};
}

export default function RegionMap({title,map,canTravel,manager,busy,travel}:{
  title:string;map:RegionGraph;canTravel:boolean;manager:boolean;busy:boolean;travel:(connectionId:string)=>void;
}){
  const [selection,setSelection]=useState('');
  const viewport=useRef<HTMLDivElement>(null);
  const nodes=map.nodes;
  const current=nodes.find(node=>node.state==='current');
  const selected=nodes.find(node=>node.id===selection)??current;
  const {points,width,height}=layout(map);
  const selectedX=selected?points.get(selected.id)?.x:undefined;
  const selectedY=selected?points.get(selected.id)?.y:undefined;
  useEffect(()=>{
    const element=viewport.current;
    if(element&&selectedX!==undefined&&selectedY!==undefined){
      element.scrollLeft=selectedX-element.clientWidth/2;
      element.scrollTop=selectedY-element.clientHeight/2;
    }
  },[selectedX,selectedY]);
  const directions=new Set(map.routes.map(({from,to})=>from+'>'+to));
  return <section className="region-map" aria-label="Region map">
    <header><h2>{title}</h2>{current&&<p>Party at {current.name}</p>}</header>
    <div className="region-map-viewport" ref={viewport}>
      <div className="region-map-stage" style={{width,height}}>
        <div aria-hidden="true">{map.routes.map(({from,to,frontier})=>{
          const start=points.get(from),end=points.get(to);
          const reverse=directions.has(to+'>'+from);
          if(!start||!end||reverse&&from>to)return null;
          const dx=end.x-start.x,dy=end.y-start.y,distance=Math.hypot(dx,dy);
          return <span className="region-map-route" key={from+'>'+to} data-frontier={frontier} data-return={reverse}
            style={{left:start.x+dx*26/distance,top:start.y+dy*26/distance,width:distance-52,
              transform:'rotate('+Math.atan2(dy,dx)+'rad)'}}/>;
        })}</div>
        {nodes.map(node=>{
          const point=points.get(node.id)!;
          return <button className="region-map-node" type="button" key={node.id} data-state={node.state}
            aria-current={node.state==='current'?'location':undefined} aria-pressed={selected?.id===node.id}
            aria-label={node.name+' · '+stateLabel[node.state]} style={{left:point.x,top:point.y}}
            onClick={()=>setSelection(node.id)}>
            <span className="region-map-marker" aria-hidden="true">{node.state==='current'?'●':node.state==='undiscovered'?'?':'◆'}</span>
            <span>{node.name}</span>
          </button>;
        })}
      </div>
    </div>
    {selected&&<div className="region-map-details">
      <label>Explore locations <select value={selected.id} onChange={event=>setSelection(event.target.value)}>
        {nodes.map(node=><option key={node.id} value={node.id}>{node.name} · {stateLabel[node.state]}</option>)}
      </select></label>
      <div aria-live="polite"><strong>{selected.name}</strong> <span className="region-map-state">{stateLabel[selected.state]}</span>
        <p>{selected.description}</p></div>
      {selected.connectionId&&canTravel&&<GameButton variant="secondary" disabled={busy}
        onClick={()=>travel(selected.connectionId!)}>{manager?'Travel to ':'Request travel to '}{selected.name}</GameButton>}
    </div>}
  </section>;
}
