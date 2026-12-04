import {z} from 'zod';
export const WIDTH=28,HEIGHT=18,TILE=16;
export const tileKinds=['grass','path','water','bridge','tree','roof','wall','reed','flower','floor','counter','carpet','shelf','door'] as const;
export type Tile=typeof tileKinds[number];
export type Point={x:number;y:number};
export const blocked=(tile:Tile)=>['water','tree','roof','wall','counter','shelf'].includes(tile);
const key=z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const point=z.object({x:z.number().int().min(0).max(WIDTH-1),y:z.number().int().min(0).max(HEIGHT-1)}).strict();
const base={key,label:z.string().trim().min(1).max(100),at:point,npc:z.object({name:z.string().min(1).max(80),number:z.number().int().min(1).max(1025)}).strict().optional()};
export const worldMarkerInput=z.discriminatedUnion('kind',[
 z.object({...base,kind:z.literal('travel')}).strict(),
 z.object({...base,kind:z.literal('choose')}).strict(),
 z.object({...base,kind:z.literal('discover-encounter')}).strict(),
 z.object({...base,kind:z.literal('door'),target:key,arrival:point}).strict(),
 z.object({...base,kind:z.literal('service'),service:z.enum(['healing','market']),dialogue:z.string().min(1).max(1000)}).strict()
]);
export const worldMapInput=z.object({
 version:z.literal(1),id:key,name:z.string().min(1).max(100),scene:key,
 tiles:z.array(z.array(z.enum(tileKinds)).length(WIDTH)).length(HEIGHT),spawn:point,
 markers:z.array(worldMarkerInput).max(40)
}).strict().superRefine((map,ctx)=>{
 const err=(message:string)=>ctx.addIssue({code:'custom',message});
 const valid=(p:Point)=>{const tile=map.tiles[p.y]?.[p.x];return tile!==undefined&&!blocked(tile);};
 if(!valid(map.spawn))err('Spawn must be walkable');
 const ids=new Set<string>(),positions=new Set<string>();
 for(const m of map.markers){const pos=m.at.x+','+m.at.y;if(ids.has(m.key)||positions.has(pos))err('Marker keys and positions must be unique');ids.add(m.key);positions.add(pos);if(!valid(m.at))err('Marker must be on a walkable tile');}
 const seen=new Set<string>(),queue=[map.spawn];
 while(queue.length){const p=queue.shift()!,k=p.x+','+p.y;if(seen.has(k)||!map.tiles[p.y]?.[p.x]||!valid(p))continue;seen.add(k);for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]])queue.push({x:p.x+dx,y:p.y+dy});}
 for(const m of map.markers)if(!seen.has(m.at.x+','+m.at.y))err('Unreachable marker: '+m.key);
});
export type WorldMap=z.output<typeof worldMapInput>;
export type WorldMarker=z.output<typeof worldMarkerInput>;
export const mapTile=(map:WorldMap,x:number,y:number):Tile=>map.tiles[y]?.[x]??'wall';
export function validateMapLinks(maps:readonly WorldMap[],scenes:readonly {key:string;choices:readonly {key:string;kind:string}[]}[],connections:readonly {key:string;from:string;to:string}[]){
 const byId=new Map(maps.map(m=>[m.id,m]));if(byId.size!==maps.length)throw Error('Duplicate map ID');
 for(const map of maps){const scene=scenes.find(s=>s.key===map.scene);if(!scene)throw Error('Unknown scene '+map.scene);
  for(const m of map.markers){
   if(m.kind==='door'){const target=byId.get(m.target);if(!target||target.scene!==map.scene||blocked(mapTile(target,m.arrival.x,m.arrival.y))||!target.markers.some(exit=>exit.kind==='door'&&exit.target===map.id&&!blocked(mapTile(map,exit.arrival.x,exit.arrival.y))))throw Error('Invalid interior door '+m.key);}
   else if(m.kind==='travel'){if(!connections.some(c=>c.key===m.key&&c.from===map.scene&&maps.some(t=>t.scene===c.to)))throw Error('Unknown travel connection '+m.key);}
   else if(m.kind==='choose'||m.kind==='discover-encounter'){if(!scene.choices.some(c=>c.key===m.key&&(m.kind==='discover-encounter'?c.kind==='encounter':c.kind!=='encounter')))throw Error('Unknown quest action '+m.key);}
  }
 }
}
