/** Pokemon in 5th Edition, Gen I-VII, Pokemon Care: Pokemon Center recovery.
 * Only HP is persisted by the current engine. No invented PP/status ledger.
 */
export function centerHealth(maximum:number,current:number|null|undefined){
 const hp=current??maximum;
 if(!Number.isSafeInteger(maximum)||maximum<1||!Number.isSafeInteger(hp)||hp<0||hp>maximum)throw Error('Invalid saved health.');
 return {hp:maximum,restored:maximum-hp};
}
