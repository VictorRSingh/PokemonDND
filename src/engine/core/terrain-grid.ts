import type { Position } from './types';
export type Terrain = 'normal'|'wall'|'blocked'|'difficult'|'water'|'hazard';
export type TerrainMap = Readonly<Record<string,Terrain>>;
export const terrainKey=(p:Position)=>`${p.x},${p.y}`;
export const terrainMultiplier=(terrain:Terrain)=>terrain==='wall'||terrain==='blocked'?Infinity:terrain==='difficult'||terrain==='water'?2:1;
