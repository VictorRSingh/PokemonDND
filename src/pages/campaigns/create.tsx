import EnvironmentRules from '@/components/campaign/EnvironmentRules';
import {setCampaignEnvironmentRule} from '@/engine/core/campaign-rules';
import Head from 'next/head';
import { FaArrowLeft, FaMap, FaPlus, FaUser, FaUsers } from 'react-icons/fa';
import { GameButton, GameCard, GameLink } from '@/components/game/GameUI';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { requireSession } from '@/lib/require-session';
import { createCampaign, type CreateCampaignInput } from '@/lib/campaign-client';
export const getServerSideProps = requireSession;
const field = 'game-field';
function Field({label,children}:{label:string;children:ReactNode}) { return <label className="block space-y-2"><span className="block text-sm font-medium">{label}</span>{children}</label>; }
function Choice<T extends string>({label,value,options,onChange}:{label:string;value:T;options:readonly (readonly [T,string])[];onChange:(v:T)=>void}) { return <Field label={label}><select className={field} value={value} onChange={e=>onChange(e.target.value as T)}>{options.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></Field>; }
export default function CreateCampaignPage() {
 const router=useRouter();
 const [form,setForm]=useState<CreateCampaignInput>({name:'',description:'',playMode:'solo',experienceType:'adventure',dmMode:'automated',ownerIsPlayer:true,settings:{maxPlayers:1,allowLateJoin:true,allowPlayerInvites:false,allowPlayerEncounterCreation:true,characterImportPolicy:'unrestricted',disconnectedPlayerPolicy:'automated',disconnectTimeoutSeconds:60,defaultActivePokemonLimit:1,difficulty:'normal'}});
 useEffect(()=>{if(!router.isReady)return;const mode=router.query.play;if(mode==='solo'||mode==='multiplayer')changeMode(mode);if(router.query.mode==='encounter'||router.query.mode==='adventure')setForm(f=>({...f,experienceType:router.query.mode as 'encounter'|'adventure'}));},[router.isReady,router.query.mode,router.query.play]);
 const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const lock=useRef(false); const [createdId,setCreatedId]=useState<string|null>(null);
 const update=<K extends keyof CreateCampaignInput>(key:K,value:CreateCampaignInput[K])=>setForm(f=>({...f,[key]:value}));
 const setting=<K extends keyof CreateCampaignInput['settings']>(key:K,value:CreateCampaignInput['settings'][K])=>setForm(f=>({...f,settings:{...f.settings,[key]:value}}));
 const solo=form.playMode==='solo'; const automated=form.dmMode==='automated';
 function changeMode(playMode:CreateCampaignInput['playMode']) {setForm(f=>({...f,playMode,...(playMode==='solo'?{dmMode:'automated' as const,ownerIsPlayer:true}:{}),settings:{...f.settings,maxPlayers:playMode==='solo'?1:4,...(playMode==='solo'?{characterImportPolicy:f.settings.characterImportPolicy==='dm_approval'?'unrestricted' as const:f.settings.characterImportPolicy,allowPlayerInvites:false}: {})}}));}
 function changeDm(dmMode:CreateCampaignInput['dmMode']) {setForm(f=>({...f,dmMode,ownerIsPlayer:dmMode==='automated'?true:f.ownerIsPlayer,settings:{...f.settings,characterImportPolicy:dmMode==='automated'&&f.settings.characterImportPolicy==='dm_approval'?'unrestricted':f.settings.characterImportPolicy}}));}
 async function submit(e:FormEvent<HTMLFormElement>) {e.preventDefault();if(lock.current||createdId)return; if(!form.name.trim()){setError('Enter an adventure name.');return;} lock.current=true;setBusy(true);setError('');try {const result=await createCampaign({...form,name:form.name.trim(),description:form.description.trim()});setCreatedId(result.campaign.id);await router.push(`/campaigns/${result.campaign.id}/${form.playMode==="multiplayer"&&form.experienceType==="adventure"?"lobby":"setup"}`);}catch(e){setError(e instanceof Error?e.message:'Unable to create campaign');}finally{lock.current=false;setBusy(false);}}
 return <div className="game-container game-form-shell rpg-setup">
   <Head><title>Create Adventure | Pokémon DND</title></Head>
   <Link href="/campaigns" className="game-back"><FaArrowLeft aria-hidden="true" /> Your Adventures</Link>
   <header className="adventure-title"><h1><FaMap aria-hidden="true" /> Create Adventure</h1></header>
   <form onSubmit={submit} className="game-form">
     <fieldset disabled={busy || !!createdId} className="game-form-section">
       <GameCard className="game-form-section">
         <h2>1. Name and game mode</h2>
         <Field label="Adventure name"><input className={field} required maxLength={100} value={form.name} onChange={event => update('name', event.target.value)} /></Field>
         <Field label="Description (optional)"><textarea className={field} rows={3} maxLength={2000} value={form.description} onChange={event => update('description', event.target.value)} /></Field>
         <fieldset>
           <legend className="mb-2 font-semibold">Who is playing?</legend>
           <div className="game-modes">
             <label><input type="radio" name="play-mode" checked={solo} onChange={() => changeMode('solo')} /><FaUser aria-hidden="true" /> Solo</label>
             <label><input type="radio" name="play-mode" checked={!solo} onChange={() => changeMode('multiplayer')} /><FaUsers aria-hidden="true" /> Multiplayer</label>
           </div>
         </fieldset>
         {solo ? <p>Your Dungeon Master is automated.</p>
           : <Choice label="Dungeon Master" value={form.dmMode} options={[["automated", "Automated"], ["human", "Human"], ["assisted", "Assisted"]]} onChange={changeDm} />}
         {!automated && <label className="flex gap-2"><input type="checkbox" checked={form.ownerIsPlayer} onChange={event => update('ownerIsPlayer', event.target.checked)} /> I also control Pokemon</label>}
         <Choice label="Experience" value={form.experienceType} options={[["encounter", "Encounters"], ["adventure", "Full adventure"]]} onChange={value => update('experienceType', value)} />
       </GameCard>
       <GameCard>
         <details className="game-advanced">
           <summary>Advanced settings</summary>
           <div>
             <section className="game-card game-form-section">
               <h2>Gameplay rules</h2>
               <Choice label="Difficulty" value={form.settings.difficulty} options={[["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"], ["custom", "Custom"]]} onChange={value => setting('difficulty', value)} />
               <Field label="Active Pokémon per trainer"><select className={field} value={form.settings.defaultActivePokemonLimit} onChange={event => setting('defaultActivePokemonLimit', Number(event.target.value))}>{[1, 2, 3, 4, 5, 6].map(value => <option key={value}>{value}</option>)}</select></Field>
               <Field label="Trainer imports"><select className={field} value={form.settings.characterImportPolicy} onChange={event => setting('characterImportPolicy', event.target.value as CreateCampaignInput['settings']['characterImportPolicy'])}><option value="unrestricted">Allow imports</option><option value="fresh_start">Fresh start</option><option value="restricted">Restricted</option>{!automated && <option value="dm_approval">DM approval</option>}</select></Field>
             </section>
             <EnvironmentRules settings={form.settings} onChange={(flag, enabled) => setForm(previous => ({ ...previous, settings: { ...previous.settings, battleRules: setCampaignEnvironmentRule(previous.settings, flag, enabled) } }))} />
             {!solo && <section className="game-card game-form-section">
               <h2>Party rules</h2>
               <Field label="Maximum trainers"><select className={field} value={form.settings.maxPlayers} onChange={event => setting('maxPlayers', Number(event.target.value))}>{Array.from({ length: 9 }, (_, index) => index + 2).map(value => <option key={value}>{value}</option>)}</select></Field>
               {([['allowLateJoin', 'Allow late joining'], ['allowPlayerInvites', 'Allow player invitations'], ['allowPlayerEncounterCreation', 'Allow players to create encounters']] as const).map(([key, label]) => <label key={key} className="flex gap-2"><input type="checkbox" checked={form.settings[key]} onChange={event => setting(key, event.target.checked)} />{label}</label>)}
               <Choice label="Disconnected players" value={form.settings.disconnectedPlayerPolicy} options={[["pause", "Pause"], ["skip", "Skip turn"], ["automated", "Automated takeover"]]} onChange={value => setting('disconnectedPlayerPolicy', value)} />
               <Field label="Disconnect grace period (seconds)"><select className={field} value={form.settings.disconnectTimeoutSeconds} onChange={event => setting('disconnectTimeoutSeconds', Number(event.target.value))}>{Array.from({ length: 12 }, (_, index) => (index + 1) * 15).map(value => <option key={value}>{value}</option>)}</select></Field>
             </section>}
           </div>
         </details>
       </GameCard>
     </fieldset>
     {error && <p role="alert" className="game-error">{error}</p>}
     <div className="game-form-actions">
       {createdId ? <GameLink href={`/campaigns/${createdId}/setup`}>Open Adventure</GameLink>
         : <GameButton disabled={busy} type="submit"><FaPlus aria-hidden="true" />{busy ? 'Creating…' : 'Continue to party setup'}</GameButton>}
       <GameLink href="/campaigns" variant="secondary">Cancel</GameLink>
     </div>
   </form>
 </div>;
}
