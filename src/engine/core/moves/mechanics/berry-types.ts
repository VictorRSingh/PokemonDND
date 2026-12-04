import type {ElementalType} from '../../../data/types';
// The local Natural Gift source supplies the complete berry/type table, including legacy spellings.
const groups:Readonly<Record<ElementalType,readonly string[]>>={normal:['chilan'],fire:['cherri','cheri','occa'],water:['chesto','passho'],electric:['pecha','waccan'],grass:['rawst','rindo'],ice:['aspear','yache'],fighting:['leppa','chople'],poison:['oran','kebia'],ground:[],flying:['lum','coba'],psychic:['sitrus','payapa'],bug:['tanga'],rock:['charti'],ghost:['kasib'],dragon:['haban'],dark:['colbur'],steel:['babiri','razz'],fairy:['roseli']};
const berries=new Map(Object.entries(groups).flatMap(([type,names])=>names.map(name=>[name,type as ElementalType] as const)));
export function berryType(item?:string){return item?berries.get(item.trim().toLowerCase().replace(/[_ ]+/g,'-').replace(/-berry$/,'')):undefined;}
export function naturalGiftType(item?:string){const type=berryType(item);if(!type)throw Error('Natural Gift requires a known held berry');return type;}
