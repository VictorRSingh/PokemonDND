// Pokemon 5e Gen I–VII handbook, Other Held Items and Pokemon-Specific Held Items.
// https://www.scribd.com/document/677468508/Pokemon-5e-Livro-de-Regras-Gen-1-7
// Prices only; inclusion does not implement the item's passive effect.
// Items without a listed numeric price are intentionally omitted.
export const handbookHeldPrices:Readonly<Record<string,number>>=Object.freeze({
 airballoon:1000,assaultvest:2000,blackbelt:4400,blackglasses:4400,blacksludge:2000,bigroot:4400,charcoal:4400,
 damprock:2500,dragonfang:4400,ejectbutton:4000,flameorb:2000,focusband:1000,hardstone:4400,heatrock:2500,
 icyrock:2500,kingsrock:4000,leftovers:4400,lifeorb:2000,luckyegg:5000,magnet:4400,metalcoat:4000,
 miracleseed:4400,mysticwater:4400,nevermeltice:4400,poisonbarb:4400,polkadotbow:4400,quickclaw:1000,
 razorclaw:4000,scopelens:2500,sharpbeak:4400,shellbell:4400,silkscarf:4400,silverpowder:4400,smokeball:4400,
 smoothrock:2500,softsand:4400,soothebell:6000,spelltag:4400,toxicorb:2000,twistedspoon:4400,widelens:4400,
 deepseascale:4000,deepseatooth:4000,gracideaflower:1400,griseousorb:7000,lightball:1400,luckypunch:1200,
 metalpowder:1200,stick:1200,thickclub:4400,expshare:7500
});
export function handbookHeldPrice(id?:string):number|undefined{
 const key=id?.trim().toLowerCase().replace(/[-_\s'’]/g,'');
 return key&&Object.prototype.hasOwnProperty.call(handbookHeldPrices,key)?handbookHeldPrices[key]:undefined;
}
