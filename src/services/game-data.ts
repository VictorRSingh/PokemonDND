import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGameDataRegistry, type GameDataRegistry } from '@/engine/data/registry';

let registry:GameDataRegistry|undefined;
export function gameData(){
  const load=(name:string)=>JSON.parse(readFileSync(join(process.cwd(),'public','data',name+'.json'),'utf8'));
  return registry??=createGameDataRegistry(load('pokemon_master_list'),load('move_list'),load('nature_list'));
}
