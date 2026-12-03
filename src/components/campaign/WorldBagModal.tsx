import {useEffect,useId,useRef} from 'react';
import CaptureBag from './CaptureBag';
import type {ShopItem,MedicineId} from '@/engine/core/shop-items';
import styles from '@/styles/world-preview.module.css';

export default function WorldBagModal({id,onClose,returnFocus,shop=false,onBuy,shopBusy,shopError,revision,onSell,onUse,targets}:{id:string;onClose:()=>void;returnFocus:()=>HTMLElement|null|undefined;shop?:boolean;onBuy?:(item:ShopItem,quantity:number)=>Promise<void>;shopBusy?:boolean;shopError?:string;revision?:number;onSell?:(item:ShopItem,quantity:number)=>Promise<void>;onUse?:(item:MedicineId,pokemonId:string)=>Promise<void>;targets?:{id:string;name:string;hp:number;max:number}[]}){
 const dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null);
 const title=useId();
 useEffect(()=>{
  const el=dialog.current;if(!el)return;
  const opener=document.activeElement as HTMLElement|null;
  el.showModal();heading.current?.focus({preventScroll:true});
  return()=>{if(el.open)el.close();const target=returnFocus()??opener;if(target?.isConnected)target.focus({preventScroll:true});};
 },[]);
 return <dialog ref={dialog} className={styles.encounterModal+' '+styles.bagModal} aria-labelledby={title} data-world-bag onCancel={event=>{event.preventDefault();onClose();}}>
  <header className={styles.modalHeader}><div><small>ADVENTURE INVENTORY</small><h2 id={title} ref={heading} tabIndex={-1}>{shop?'Market':'Bag'}</h2></div><button className={styles.bagClose} aria-label="Close bag" onClick={onClose}>×</button></header>
  <div className={styles.modalBody}><CaptureBag id={id} shop={shop} onBuy={onBuy} shopBusy={shopBusy} shopError={shopError} revision={revision} onSell={onSell} onUse={onUse} targets={targets}/></div>
  <footer className={styles.modalFooter}><button className={styles.modalButton} onClick={onClose}>Back to game</button></footer>
 </dialog>;
}
