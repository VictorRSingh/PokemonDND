import type {Combatant} from './types';
import type {AbilityKey} from '../data/types';
export const powerChoices=['str','dex','int','wis','cha'] as const;
export function powerSwap(p:Combatant){return p.modifiers?.find(m=>m.kind==='power-trick')?.ability}
export function effectiveScores(p:Combatant){const ability=powerSwap(p);const swapped=ability?{...p.abilityScores,[ability]:p.armorClass}:p.abilityScores;const base=p.modifiers?.some(m=>m.kind==='superpower')?{...swapped,str:10,dex:10}:swapped;const bonus=(p.modifiers??[]).filter(m=>m.kind==='all-score-boost').length;return bonus?{str:base.str+bonus,dex:base.dex+bonus,con:base.con+bonus,int:base.int+bonus,wis:base.wis+bonus,cha:base.cha+bonus}:base}
export function acupuncture(p:Combatant,face:number){return p.modifiers?.some(m=>m.kind==='acupressure'&&m.amount===face)?1:0}
export function saveBoost(p:Combatant){return acupuncture(p,4)}
export function criticalBoost(p:Combatant){return acupuncture(p,5)}
export function stringPenalty(p:Combatant){return 10*(p.modifiers??[]).filter(m=>m.kind==='string-shot').length}
export function stringsRestrained(p:Combatant){return stringPenalty(p)>0&&Math.max(0,...Object.values(p.speed))+(p.modifiers??[]).reduce((n,m)=>n+(m.kind==='autotomize'||m.kind==='shift-gear'?10:m.kind==='rock-polish'||m.kind==='agility'?20:0),0)<=stringPenalty(p)}
export function withoutWorkUp<T extends Combatant>(p:T):T{return p.modifiers?.some(m=>m.kind==='work-up')?{...p,modifiers:p.modifiers.filter(m=>m.kind!=='work-up')}:p}
export function recordActivity<T extends Combatant>(p:T):T{return {...p,workUpActivity:true}}
export function clearAcupressure<T extends Combatant>(p:T):T{const old=p.modifiers?.find(m=>m.kind==='acupressure');return old?{...p,temporaryHP:old.amount===3&&old.grantedTemp?0:p.temporaryHP,modifiers:p.modifiers!.filter(m=>m.kind!=='acupressure')}:p}
const statChangeKinds=new Set(['growl','leer','tail-whip','howl','focus-energy','sand-attack','charm','harden','defense-curl','iron-defense','autotomize','rock-polish','bulk-up-attack','bulk-up-ac','hone-claws','shell-smash','string-shot','acupressure','work-up','agility','cotton-guard','calm-mind','growth','sharpen','nasty-plot','minimize','coil','defend-order','dragon-dance','quiver-dance','shift-gear','tail-glow','charge','rage','acid-armor','cosmic-power','feather-dance','fake-tears','metal-sound','sweet-scent','persistent-ac-penalty','persistent-attack-penalty','all-score-boost','v-create','superpower','stockpile','kinesis','geomancy','hammer-slow','shadow-ball','attack-disadvantage','crush-claw','flame-charge','fell-stinger','acid-spray','cotton-spore','clanging-scales','tearful-look','leaf-storm','snarl','guard-split','guard-swap','guard-swap-target','speed-swap','speed-swap-target','flower-shield','magnetic-flux']);
export function clearStatChanges<T extends Combatant>(p:T):T{return p.modifiers?.some(m=>statChangeKinds.has(m.kind))?{...p,modifiers:p.modifiers.filter(m=>!statChangeKinds.has(m.kind))}:p}
