import {useEffect,useState} from 'react';
import {GameButton} from '@/components/game/GameUI';
import {ballIds,type BallId,basicBallRules} from '@/engine/core/handbook-capture';
import {shopItems,shopIds,medicineIds,medicineNames,medicines,salePrice,type ShopItem,type MedicineId} from '@/engine/core/shop-items';
import {request} from '@/lib/game-client';
export type CaptureBagView={schemaReady:boolean;supported:boolean;hasTrainer:boolean;claimed:boolean;active:boolean;stock:Record<BallId,number>;shopReady?:boolean;money?:number;potion?:number;expanded?:boolean;superpotion?:number;hyperpotion?:number};
export const ballNames:Record<BallId,string>={pokeball:'Poké Ball',greatball:'Great Ball',ultraball:'Ultra Ball',hyperball:'Hyper Ball'};
export default function CaptureBag({id,shop=false,onBuy,shopBusy=false,shopError='',revision=0,onSell,onUse,targets=[]}:{id:string;shop?:boolean;onBuy?:(item:ShopItem,quantity:number)=>Promise<void>;shopBusy?:boolean;shopError?:string;revision?:number;onSell?:(item:ShopItem,quantity:number)=>Promise<void>;onUse?:(item:MedicineId,pokemonId:string)=>Promise<void>;targets?:{id:string;name:string;hp:number;max:number}[]}){
 const path='/api/campaigns/'+encodeURIComponent(id)+'/capture-bag';
 const [selling,setSelling]=useState(false),[target,setTarget]=useState('');
 const [quantities,setQuantities]=useState<Partial<Record<ShopItem,number>>>({});
 const [view,setView]=useState<CaptureBagView>(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let live=true;request<CaptureBagView>(path).then(v=>{if(live)setView(v)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[path,revision]);
 async function claim(){
  if(busy)return;setBusy(true);setError('');
  try{await request(path,'POST',{kind:'claim-starter-kit'});setView(await request<CaptureBagView>(path));}catch(e){setError(e instanceof Error?e.message:'Could not claim kit.');}finally{setBusy(false);}
 }
 const count=(item:ShopItem)=>!view?0:item in medicines?view[item as MedicineId]??0:view.stock[item as BallId];
 const name=(item:ShopItem)=>item in medicines?medicineNames[item as MedicineId]:ballNames[item as BallId];
 const desc=(item:ShopItem)=>item in medicines?('Restores '+medicines[item as MedicineId].healingDice+'d'+medicines[item as MedicineId].healingSides+' + '+medicines[item as MedicineId].bonus+' HP'):'Capture bonus +'+basicBallRules[item as BallId].modifier;
 const items=shopIds.filter(item=>view?.expanded||!['superpotion','hyperpotion'].includes(item));
 return <section className="campaign-panel capture-bag"><h2>{shop?'Kecleon’s Market':'Inventory'}</h2>
 {(error||shopError)&&<p role="alert">{error||shopError}</p>}
 {!view?<p role="status">Loading inventory...</p>:!view.schemaReady?<p>The capture inventory migration is required.</p>:!view.supported?<p>Capture trials currently support automated solo adventures.</p>:!view.hasTrainer?<p>Create your campaign trainer first.</p>:<>
  {view.shopReady&&<div className="shop-wallet"><strong>Wallet</strong><b>₽{(view.money??0).toLocaleString()}</b></div>}
  {shop&&!view.shopReady&&<p>Market migration required.</p>}
  {shop&&view.expanded&&<div className="shop-mode" role="group" aria-label="Market transaction"><GameButton data-shop-mode="buy" variant={selling?"secondary":"primary"} aria-pressed={!selling} disabled={busy||shopBusy} onClick={()=>{setSelling(false);setQuantities({});setError("")}}>Buy</GameButton><GameButton data-shop-mode="sell" variant={selling?"primary":"secondary"} aria-pressed={selling} disabled={busy||shopBusy} onClick={()=>{setSelling(true);setQuantities({});setError("")}}>Sell</GameButton></div>}
  {shop&&view.shopReady&&view.claimed&&<div className="shop-list">{selling&&!items.some(item=>count(item)>0)&&<p>No items available to sell.</p>}{items.filter(item=>!selling||count(item)>0).map(item=>{const quantity=quantities[item]??1,cost=(selling?salePrice(item):shopItems[item].price)*quantity;return <article key={item} data-shop-item={item}><div><strong>{name(item)}</strong><small>{desc(item)}</small><small>₽{selling?salePrice(item):shopItems[item].price} each · Own {count(item)}</small></div><label>Quantity<input aria-label={'Quantity '+item} type="number" min={1} max={selling?Math.min(20,count(item)):20} value={quantity} onChange={e=>setQuantities({...quantities,[item]:Math.max(1,Math.min(selling?Math.min(20,count(item)):20,Math.floor(Number(e.target.value)||1)))})}/></label><GameButton disabled={busy||shopBusy||(selling?!onSell||quantity>count(item):!onBuy||cost>(view.money??0))} onClick={()=>{const action=selling?onSell:onBuy;if(!action)return;setBusy(true);setError('');void action(item,quantity).then(()=>request<CaptureBagView>(path)).then(setView).catch(e=>setError(e.message)).finally(()=>setBusy(false))}}>{selling?"Sell":"Buy"} · ₽{cost}</GameButton></article>})}</div>}
  {!shop&&<div className="capture-stock">{ballIds.map(ball=><article key={ball}><span className="capture-ball-icon" aria-hidden="true"/><div><strong>{ballNames[ball]}</strong><small>Capture bonus +{basicBallRules[ball].modifier}</small></div><b>×{view.stock[ball]}</b></article>)}{view.shopReady&&medicineIds.filter(item=>items.includes(item)).map(item=><article key={item}><span aria-hidden="true">+</span><div><strong>{name(item)}</strong><small>{desc(item)}</small></div><b>x{count(item)}</b></article>)}</div>}
  {!shop&&view.expanded&&onUse&&<section className="shop-list"><h3>Use medicine</h3><label>Travelling Pokemon<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose an injured Pokemon</option>{targets.filter(p=>p.hp>0&&p.hp<p.max).map(p=><option key={p.id} value={p.id}>{p.name} ({p.hp}/{p.max} HP)</option>)}</select></label>{medicineIds.map(item=><GameButton key={item} disabled={busy||shopBusy||!count(item)||!targets.some(p=>p.id===target&&p.hp>0&&p.hp<p.max)} onClick={()=>{setBusy(true);void onUse(item,target).then(()=>request<CaptureBagView>(path)).then(setView).catch(e=>setError(e.message)).finally(()=>setBusy(false))}}>Use {name(item)} (x{count(item)})</GameButton>)}</section>}
  {!view.claimed&&<GameButton disabled={busy||shopBusy||!view.active} onClick={()=>void claim()}>Claim 5 Poké Balls (one-time starter kit)</GameButton>}
  <p>Each attempt consumes one ball and your active Pokémon's action. Successful catches enter your campaign collection, not your personal collection or the active party. {view.shopReady?'Visit Kecleon’s Market to replenish supplies. Medicine can be used during combat or from the travelling bag when progression is enabled.':'Market migration required before purchasing supplies.'}</p>
 </>}
 </section>
}
