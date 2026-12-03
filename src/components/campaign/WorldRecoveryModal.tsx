import {useEffect,useRef,useId} from 'react';
import Link from 'next/link';
import type {AdventureView} from '@/lib/adventure-view';
import type {PartyPokemon} from '@/lib/bellwater-preview';
import {PokemonSprite} from '@/components/game/GameUI';
import styles from '@/styles/world-preview.module.css';
export default function WorldRecoveryModal({view,party,allowed,canHeal,busy,error,retry,onRetry,onRefresh,onHeal,onTravel}:{view:AdventureView;party:PartyPokemon[];allowed:boolean;canHeal:boolean;busy:boolean;error:string;retry:boolean;onRetry:()=>void;onRefresh:()=>void;onHeal:()=>void;onTravel:(id:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),title=useId(),heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{const el=dialog.current;if(!el)return;el.showModal();heading.current?.focus({preventScroll:true});return()=>{if(el.open)el.close()};},[]);
 const world=view.world!,base='/campaigns/'+encodeURIComponent(view.next.campaignId);
 const atLanding=world.location==='landing',allFainted=party.length>0&&party.every(p=>p.hp===0);
 // Recovery follows authored connections, not a teleport or a change to the defeat policy.
 const destination=world.location==='tower'?'causeway':'landing';
 const connection=world.connections.find(c=>c.origin===world.location&&c.destination===destination);
 const canRecover=allowed&&allFainted&&view.campaign.status==='active'&&['scene','exploration'].includes(view.next.state);
 return <dialog ref={dialog} data-world-recovery className={styles.encounterModal+' '+styles.bagModal} aria-labelledby={title} onCancel={e=>e.preventDefault()}>
 <header className={styles.modalHeader}><div><small>PARTY RECOVERY</small><h2 ref={heading} tabIndex={-1} id={title}>{allFainted?'Your party fainted':'Travelling party unavailable'}</h2></div><span>Progress saved</span></header>
 <div className={styles.modalBody}><section className={styles.recoveryPanel}>
 <p>{allFainted?'Your adventure is saved. Your Pokémon cannot explore until they recover.':'Review your selected party before continuing.'}</p>
 {party.map(p=><article key={p.id}><PokemonSprite name={p.name} number={p.number}/><div><strong>{p.name}</strong><small>{p.hp}/{p.max} HP · {p.hp===0?'Fainted':'Standing'}</small></div></article>)}
 {canRecover?<p>{atLanding?'Chansey can restore your travelling party at the Healing Centre.':'Return safely to Reed Landing using the existing route, then visit Chansey for recovery.'}</p>:<p>Automatic recovery is unavailable under the current party or campaign rules. Review your Pokémon or ask the campaign owner.</p>}
 {error&&<p role="alert">{error}</p>}{retry&&<div className={styles.dialogueActions}><button className={styles.modalSecondary} disabled={busy} onClick={onRetry}>Retry same action</button><button className={styles.modalSecondary} disabled={busy} onClick={onRefresh}>Refresh progress</button></div>}
 </section></div><footer className={styles.modalFooter}><Link className={styles.modalSecondary} href="/campaigns">Save & exit</Link><Link className={styles.modalSecondary} href={base+'/pokemon'}>Review Pokémon</Link>{canRecover&&(atLanding&&canHeal?<button className={styles.modalButton} disabled={busy||retry} onClick={onHeal}>Heal party</button>:connection&&!atLanding?<button className={styles.modalButton} disabled={busy||retry} onClick={()=>onTravel(connection.key)}>Return to {world.locations.find(l=>l.key===destination)?.name??destination}</button>:null)}</footer></dialog>;
}
