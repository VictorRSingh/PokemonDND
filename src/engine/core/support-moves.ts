import {concentrationMoves,moveRestriction} from './concentration';
import {defensiveMoves} from './defensive-effects';
import {areaMoves} from './area-moves';
import type {Combatant,EncounterState} from './types';
type TargetMode='self'|'any'|'other'|'ally'|'enemy';
type SupportRule={range:number;target:TargetMode;heal?:readonly string[];effect?:'howl'|'focus-energy'|'refresh'|'purify'|'defense'|'stat-buff'|'advanced'|'concentration'|'field'|'delayed'|'ingrain'|'stockpile'|'weather'|'timed-buff'|'foresight'|'miracle-eye'|'odor-sleuth'|'aim'|'aromatic-mist';grassy?:boolean};
export const supportMoves:Readonly<Record<string,SupportRule>>=Object.freeze({
 ...Object.fromEntries(Object.entries(areaMoves).map(([id,rule])=>[id,{range:rule.pointRange??0,target:'self' as const}])),
 'heal-order':{range:0,target:'self',heal:['4d4','3d6','5d6','8d6']},rest:{range:0,target:'self',heal:['4d6','6d6','8d6','8d10']},swallow:{range:0,target:'self',heal:['1d6','1d12','2d8','4d6']},
 'lock-on':{range:60,target:'other',effect:'aim'},'mind-reader':{range:0,target:'self',effect:'aim'},'aromatic-mist':{range:0,target:'self',effect:'aromatic-mist'},
 foresight:{range:0,target:'self',effect:'foresight'},'miracle-eye':{range:50,target:'other',effect:'miracle-eye'},'odor-sleuth':{range:30,target:'other',effect:'odor-sleuth'},
 stockpile:{range:0,target:'self',effect:'stockpile'},'rain-dance':{range:0,target:'self',effect:'weather'},'sunny-day':{range:0,target:'self',effect:'weather'},kinesis:{range:0,target:'self',effect:'timed-buff'},'aurora-veil':{range:0,target:'self',effect:'timed-buff'},
 recover:{range:30,target:'any',heal:['1d6','2d6','4d6','6d6']},
 'soft-boiled':{range:30,target:'any',heal:['2d6','4d6','6d6','8d6']},
 'milk-drink':{range:10,target:'ally',heal:['2d6','3d6','5d6','8d6']},
 'heal-pulse':{range:30,target:'other',heal:['4d4','2d12','4d8','8d6']},
 'shore-up':{range:0,target:'self',heal:['2d8','2d10','3d10','4d12']},
 synthesis:{range:0,target:'self',heal:['2d6','4d6','6d6','8d6']},
 moonlight:{range:0,target:'self',heal:['2d6','3d6','5d6','8d6']},
 'morning-sun':{range:0,target:'self',heal:['2d6','3d6','4d6','5d6']},
 'floral-healing':{range:30,target:'any',heal:['2d8','2d10','3d10','4d12'],grassy:true},
 'bulk-up':{range:0,target:'self',effect:'stat-buff'},'hone-claws':{range:0,target:'self',effect:'stat-buff'},'shell-smash':{range:0,target:'self',effect:'stat-buff'},
 acupressure:{range:0,target:'self',effect:'advanced'},'power-trick':{range:0,target:'self',effect:'advanced'},'work-up':{range:0,target:'self',effect:'advanced'},
 howl:{range:0,target:'self',effect:'howl'},
 'focus-energy':{range:0,target:'self',effect:'focus-energy'},
 safeguard:{range:0,target:'self',effect:'field'},mist:{range:30,target:'any',effect:'field'},
 refresh:{range:0,target:'self',effect:'refresh'},
 purify:{range:15,target:'other',effect:'purify'},
 ...Object.fromEntries(concentrationMoves.filter(id=>id!=='fire-spin'&&id!=='odor-sleuth'&&!areaMoves[id]).map(id=>[id,{range:({growth:30,disable:60,'feather-dance':50,imprison:30,taunt:40} as Record<string,number>)[id]??0,target:['disable','feather-dance','imprison','taunt'].includes(id)?'other':id==='growth'?'any':'self',effect:'concentration' as const}])),
 ingrain:{range:0,target:'self',effect:'ingrain'},
 yawn:{range:30,target:'other',effect:'delayed'}, 
 ...Object.fromEntries(Object.keys(defensiveMoves).map(id=>[id,{range:0,target:'self',effect:'defense' as const}]))
});
export function battleTargetMode(moveId:string):TargetMode{return supportMoves[moveId]?.target??(['switcheroo','trick'].includes(moveId)?'other':'enemy')}
export function battleMoveTargetEligible(actor:Combatant,target:Combatant,moveId:string){
 if(target.kind!=='pokemon'||target.deployment!=='active'||target.currentHP<=0)return false;
 switch(battleTargetMode(moveId)){
 case 'self':return target.id===actor.id;
 case 'any':return true;
 case 'other':return target.id!==actor.id;
 case 'ally':return target.sideId===actor.sideId;
 default:return target.sideId!==actor.sideId;
 }
}
export function battleMoveTargets(s:EncounterState,actor:Combatant,moveId:string){return s.combatants.filter(t=>battleMoveTargetEligible(actor,t,moveId)&&!moveRestriction(s,actor,moveId,t.id,!supportMoves[moveId]&&!['string-shot','growl','leer','tail-whip','sand-attack','charm','hypnosis','thunder-wave','supersonic','scary-face','fake-tears','metal-sound','sweet-scent','confide','grass-whistle','lovely-kiss','poison-powder','sleep-powder','sweet-kiss','glare','swagger','venom-drench','mean-look','spider-web','switcheroo','trick'].includes(moveId)))}
