import {useEffect,useRef,useId} from 'react';
import Link from 'next/link';
import type {AdventureView} from '@/lib/adventure-view';
import styles from '@/styles/world-preview.module.css';

export default function WorldCompletionModal({view}:{view:AdventureView}){
 const ref=useRef<HTMLDialogElement>(null),title=useId(),heading=useRef<HTMLHeadingElement>(null);
 const world=view.world;
 useEffect(()=>{const el=ref.current;if(!el)return;el.showModal();heading.current?.focus({preventScroll:true});return()=>{if(el.open)el.close()};},[]);
 if(!world)return null;
 const done=world.objectives.filter(o=>o.status==='completed').length;
 const base='/campaigns/'+encodeURIComponent(view.next.campaignId);
 return <dialog ref={ref} data-world-completion className={styles.encounterModal+' '+styles.completionModal} aria-labelledby={title} onCancel={e=>e.preventDefault()}>
 <header className={styles.modalHeader}><div><small>ADVENTURE COMPLETE</small><h2 ref={heading} tabIndex={-1} id={title}>{world.title}</h2></div><span>Progress saved</span></header>
 <div className={styles.modalBody}><section className={styles.completionSummary}><div aria-hidden="true" className={styles.completionEmblem}>★</div><h3>{view.campaign.storyVersion?"Chapter complete!":"Quest complete!"}</h3><p>{world.conclusion??'Your party completed the adventure.'}</p><strong>{done} / {world.objectives.length} objectives completed</strong><ul>{world.objectives.map(o=><li key={o.key}><span>{o.title}</span><small>{o.status==='completed'?'Completed':o.status==='failed'?'Failed':'Not completed'}</small></li>)}</ul><p>{view.campaign.storyVersion?"Your story party, experience and inventory are saved for the next chapter. Continue to the chapter map.":"Your campaign collection and inventory are saved. This adventure has ended. Review your encounters in the battle journal, or return to your adventures to start a new game."}</p></section></div>
 <footer className={styles.modalFooter}>{view.campaign.storyVersion&&<Link className={styles.modalButton} href={base+'/story'}>Chapter map</Link>}<Link className={styles.modalButton} href={base+'/history'}>View Battle Journal</Link><Link className={styles.modalSecondary} href="/campaigns">Your adventures</Link></footer>
 </dialog>;
}
