import {berryPrice} from './berry-effects';
import {handbookHeldPrice} from './handbook-held-prices';
import {basicBallRules} from './handbook-capture';
export const medicines={potion:{price:200,healingDice:2,healingSides:4,bonus:2},superpotion:{price:500,healingDice:3,healingSides:6,bonus:6},hyperpotion:{price:800,healingDice:4,healingSides:12,bonus:10}} as const;
export type MedicineId=keyof typeof medicines;
export const medicineIds=['potion','superpotion','hyperpotion'] as const;
export const medicineNames:Record<MedicineId,string>={potion:'Potion',superpotion:'Super Potion',hyperpotion:'Hyper Potion'};
export const shopItems={...basicBallRules,...medicines} as const;
export type ShopItem=keyof typeof shopItems;
export const shopIds=['pokeball','greatball','ultraball','hyperball',...medicineIds] as const satisfies readonly ShopItem[];
export function medicineHealing(item:MedicineId,hp:number,max:number,faces:readonly number[]){const rule=medicines[item];if(!rule||!Number.isSafeInteger(hp)||!Number.isSafeInteger(max)||hp<=0||hp>=max||faces.length!==rule.healingDice||faces.some(n=>!Number.isInteger(n)||n<1||n>rule.healingSides))throw Error('Medicine requires an injured conscious Pokemon and valid healing dice');return Math.min(max-hp,faces.reduce((a,b)=>a+b,rule.bonus));}
export function potionHealing(hp:number,max:number,faces:readonly number[]){return medicineHealing('potion',hp,max,faces);}
export function knownHeldItemPrice(id?:string){
 const key=id?.toLowerCase().replace(/[-_ ]/g,'');
 return key&&Object.prototype.hasOwnProperty.call(shopItems,key)?shopItems[key as ShopItem].price:berryPrice(id)??handbookHeldPrice(id);
}
export const salePrice=(item:ShopItem)=>Math.floor(shopItems[item].price/2);
