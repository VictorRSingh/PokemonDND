import { customSupportRules } from './moves/definitions/custom-support';
import {phaseState,phaseTargetAllowed,isPhaseMove} from './phase-state';
import {concentrationMoves,moveRestriction} from './concentration';
import {defensiveMoves} from './defensive-effects';
import {areaMoves,type AreaRule} from './area-moves';
import {environmentAt,terrainPreventsBonusAction} from './environment';
import {effectivePokemonTypes} from './effective-types';
import type {Combatant,EncounterState} from './types';
import type {GameDataRegistry} from '../data/registry';
type TargetMode='self'|'any'|'other'|'ally'|'enemy';
export type SupportRule={range:number;target:TargetMode;heal?:readonly string[];effect?:'howl'|'focus-energy'|'refresh'|'purify'|'defense'|'stat-buff'|'advanced'|'concentration'|'field'|'switch-lock'|'position-swap'|'effective-type'|'effective-ability'|'delayed'|'ingrain'|'stockpile'|'weather'|'timed-buff'|'foresight'|'miracle-eye'|'odor-sleuth'|'aim'|'aromatic-mist'|'hp-assignment'|'instant-faint'|'charge'|'zone'|'terrain-zone'|'clear-zones'|'move-lock';offensive?:boolean;grassy?:boolean;chargeAcBonus?:number;pointRange?:number;radius?:number;rounds?:number;zoneKind?:'diamond-storm'|'hail'|'sandstorm'|'magma-storm'|'electric-terrain'|'misty-terrain'|'psychic-terrain'|'grassy-terrain'|'rototiller';zoneDamageType?:'ice'|'rock'|'fire';zoneExcludedTypes?:readonly ('ice'|'rock'|'ground'|'steel')[];zoneDiceByLevel?:readonly [string,string,string,string];zoneAcBonus?:number;zoneSave?:'con';zoneHalfOnSave?:boolean;zoneMoveBonus?:boolean};
export const supportMoves:Readonly<Record<string,SupportRule>>=Object.freeze({
 ...Object.fromEntries(Object.entries(areaMoves).map(([id,rule])=>[id,{range:rule.pointRange??0,target:'self' as const}])),
 'forests-curse':customSupportRules['forests-curse'],'soak':customSupportRules['soak'],'trick-or-treat':customSupportRules['trick-or-treat'],
 'conversion':customSupportRules['conversion'],'conversion-2':customSupportRules['conversion-2'],
 bestow:customSupportRules.bestow,
 recycle:customSupportRules.recycle,
 'shell-trap':customSupportRules['shell-trap'],
 'baton-pass':customSupportRules['baton-pass'],
 'after-you':customSupportRules['after-you'],
 'parting-shot':customSupportRules['parting-shot'],
 instruct:{range:60,target:'other'},
 assist:{range:100,target:'ally'},
 metronome:{range:100,target:'any'},
 'nature-power':{range:100,target:'any'},'sleep-talk':{range:100,target:'any'},
 copycat:{range:50,target:'other'},'mirror-move':{range:50,target:'other'},
 mimic:customSupportRules.mimic,
 transform:customSupportRules.transform,
 'psych-up':customSupportRules['psych-up'],'heart-swap':customSupportRules['heart-swap'],'topsy-turvy':customSupportRules['topsy-turvy'],
 'substitute':customSupportRules.substitute,
 'double-team':customSupportRules['double-team'],
 'destiny-bond':customSupportRules['destiny-bond'],
 'helping-hand':customSupportRules['helping-hand'],
 smokescreen:customSupportRules.smokescreen,splash:customSupportRules.splash,teleport:customSupportRules.teleport,
 'psycho-shift':customSupportRules['psycho-shift'],
 'ion-deluge':customSupportRules['ion-deluge'],'wonder-room':customSupportRules['wonder-room'],
 embargo:customSupportRules.embargo,'magic-room':customSupportRules['magic-room'],
 'trick-room':customSupportRules['trick-room'],quash:customSupportRules.quash,
 'happy-hour':{range:0,target:'self'},
 'power-split':customSupportRules['power-split'],'power-swap':customSupportRules['power-swap'],'belly-drum':customSupportRules['belly-drum'],gravity:customSupportRules.gravity,
 'vital-throw':{range:5,target:'other',effect:'charge'},
 'camouflage':customSupportRules['camouflage'],
 'fairy-lock':{range:0,target:'self',effect:'switch-lock'},
 'ally-switch':{range:50,target:'ally',effect:'position-swap'},
 'healing-wish':{range:0,target:'self',effect:'concentration'},
 'lunar-dance':{range:0,target:'self',effect:'concentration'},
 memento:customSupportRules.memento,
 'reflect-type':customSupportRules['reflect-type'],
 'simple-beam':customSupportRules['simple-beam'],
 'future-sight':{range:30,target:'other',effect:'charge'},
 'swords-dance':{range:30,target:'self',effect:'charge',chargeAcBonus:1},
 'worry-seed':customSupportRules['worry-seed'],
 'entrainment':customSupportRules['entrainment'],
 'role-play':customSupportRules['role-play'],'skill-swap':customSupportRules['skill-swap'],
 'explosion':{range:80,target:'enemy'},
 'focus-punch':{range:5,target:'self',effect:'charge'},
 bounce:{range:80,target:'self',effect:'charge'},dig:{range:80,target:'self',effect:'charge'},dive:{range:80,target:'self',effect:'charge'},fly:{range:80,target:'self',effect:'charge'},'phantom-force':{range:5,target:'self',effect:'charge'},'shadow-force':{range:80,target:'self',effect:'charge'},
 'freeze-shock':{range:50,target:'self',effect:'charge'},
 'ice-burn':{range:0,target:'self',effect:'charge'},
 'razor-wind':{range:0,target:'self',effect:'charge',chargeAcBonus:2},
 'solar-beam':{range:80,target:'self',effect:'charge'},
 'solar-blade':{range:5,target:'self',effect:'charge'},
 amnesia:{range:0,target:'self',effect:'move-lock'},
 'sky-attack':{range:80,target:'self',effect:'charge'},
 'skull-bash':{range:50,target:'self',effect:'charge'},
 'beak-blast':{range:0,target:'self',effect:'charge'},
 bide:{range:0,target:'self',effect:'charge'},
 wish:{range:50,target:'any',effect:'delayed'},
 'heal-order':{range:0,target:'self',heal:['4d4','3d6','5d6','8d6']},rest:{range:0,target:'self',heal:['4d6','6d6','8d6','8d10']},swallow:{range:0,target:'self',heal:['1d6','1d12','2d8','4d6']},
 'lock-on':customSupportRules['lock-on'],'mind-reader':customSupportRules['mind-reader'],'aromatic-mist':customSupportRules['aromatic-mist'],
 foresight:customSupportRules['foresight'],'miracle-eye':customSupportRules['miracle-eye'],'odor-sleuth':customSupportRules['odor-sleuth'],
 stockpile:customSupportRules['stockpile'],'rain-dance':{range:0,target:'self',effect:'weather'},'sunny-day':{range:0,target:'self',effect:'weather'},kinesis:{range:0,target:'self',effect:'timed-buff'},'aurora-veil':{range:0,target:'self',effect:'timed-buff'},
 recover:{range:30,target:'any',heal:['1d6','2d6','4d6','6d6']},
 'soft-boiled':{range:30,target:'any',heal:['2d6','4d6','6d6','8d6']},
 'milk-drink':{range:10,target:'ally',heal:['2d6','3d6','5d6','8d6']},
 'heal-pulse':{range:30,target:'other',heal:['4d4','2d12','4d8','8d6']},
 'shore-up':{range:0,target:'self',heal:['2d8','2d10','3d10','4d12']},
 synthesis:{range:0,target:'self',heal:['2d6','4d6','6d6','8d6']},
 roost:{range:0,target:'self',heal:['2d6','3d6','5d6','8d6']},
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
 ...Object.fromEntries(concentrationMoves.filter(id=>id!=='fire-spin'&&id!=='odor-sleuth'&&id!=='spotlight'&&!['curse','laser-focus','magnet-rise','guard-split','guard-swap','speed-swap','flower-shield','camouflage','reflect-type','hail','sandstorm','diamond-storm','magma-storm','smokescreen','power-split','gravity','mimic','outrage','transform'].includes(id)&&!areaMoves[id]).map(id=>[id,{range:({growth:30,disable:60,'feather-dance':50,imprison:30,taunt:40} as Record<string,number>)[id]??0,target:['disable','feather-dance','imprison','taunt'].includes(id)?'other':id==='growth'?'any':'self',effect:'concentration' as const}])),
 curse:customSupportRules.curse,ingrain:customSupportRules['ingrain'],
 yawn:customSupportRules['yawn'],
 'pain-split':customSupportRules['pain-split'],endeavor:customSupportRules['endeavor'],
 'gear-up':customSupportRules['gear-up'],'magnetic-flux':customSupportRules['magnetic-flux'],
 'mat-block':customSupportRules['mat-block'],
 'electric-terrain':{range:0,target:'self',effect:'terrain-zone',radius:40,rounds:3,zoneKind:'electric-terrain'},
 'grassy-terrain':{range:0,target:'self',effect:'terrain-zone',radius:40,rounds:3,zoneKind:'grassy-terrain'},
 'misty-terrain':{range:0,target:'self',effect:'terrain-zone',radius:60,rounds:3,zoneKind:'misty-terrain'},
 'psychic-terrain':{range:0,target:'self',effect:'terrain-zone',radius:40,rounds:3,zoneKind:'psychic-terrain'},
 rototiller:{range:0,target:'self',effect:'terrain-zone',radius:50,rounds:3,zoneKind:'rototiller'},
 'slack-off':customSupportRules['slack-off'],
 'follow-me':customSupportRules['follow-me'],'flower-shield':customSupportRules['flower-shield'],
 'laser-focus':customSupportRules['laser-focus'],
 'flatter':customSupportRules['flatter'],
 'play-nice':customSupportRules['play-nice'],
 'magnet-rise':customSupportRules['magnet-rise'],
 'telekinesis':customSupportRules['telekinesis'],
 'guard-split':customSupportRules['guard-split'],
 'guard-swap':customSupportRules['guard-swap'],
 'speed-swap':customSupportRules['speed-swap'],
 'natures-madness':customSupportRules['natures-madness'],'cotton-spore':customSupportRules['cotton-spore'],spotlight:customSupportRules['spotlight'],
 guillotine:customSupportRules['guillotine'],'horn-drill':customSupportRules['horn-drill'],'sheer-cold':customSupportRules['sheer-cold'],
 fissure:customSupportRules.fissure,
 ...Object.fromEntries(Object.keys(defensiveMoves).filter(id=>id!=='diamond-storm').map(id=>[id,{range:0,target:'self',effect:'defense' as const}])),
 'diamond-storm':{range:50,target:'self',effect:'zone',pointRange:50,radius:30,rounds:3,zoneKind:'diamond-storm',zoneDamageType:'rock',zoneDiceByLevel:['4d4','2d12','4d8','8d6'],zoneAcBonus:2},
 hail:{range:100,target:'self',effect:'zone',pointRange:100,radius:50,rounds:5,zoneKind:'hail',zoneDamageType:'ice',zoneExcludedTypes:['ice']},
 sandstorm:{range:100,target:'self',effect:'zone',pointRange:100,radius:50,rounds:5,zoneKind:'sandstorm',zoneDamageType:'rock',zoneExcludedTypes:['rock','ground','steel']},
 'magma-storm':{range:80,target:'self',effect:'zone',pointRange:80,radius:20,rounds:10,zoneKind:'magma-storm',zoneDamageType:'fire',zoneDiceByLevel:['3d8','5d6','4d12','8d8'],zoneSave:'con',zoneHalfOnSave:true,zoneMoveBonus:true},
 defog:{range:0,target:'self',effect:'clear-zones',radius:50}
});
/** Selection geometry, including support zones and phase-aware charged lines. Not a runtime resolver registration. */
export function battleAreaSelectionRule(s:EncounterState,actor:Combatant,moveId:string):AreaRule|undefined {
 const support=supportMoves[moveId],rule=areaMoves[moveId];
 if(moveId==='splash'||moveId==='teleport')return {pointRange:moveId==='splash'?50:40,radius:0,type:'normal',includeCaster:true};
 if(moveId==='smokescreen')return {pointRange:30,radius:0,type:'normal',includeCaster:true};
 if(support?.effect==='zone'&&support.pointRange!==undefined&&support.radius!==undefined&&support.zoneDamageType)return {pointRange:support.pointRange,radius:support.radius,type:support.zoneDamageType,includeCaster:true};
 if(support?.effect==='charge'){
  const charged=actor.modifiers?.find(m=>(m.kind==='move-charge'||m.kind==='bide'||m.kind==='phase-charge'||m.kind==='vital-throw')&&m.moveId===moveId);
  const instant=!charged&&['solar-beam','solar-blade'].includes(moveId)&&environmentAt(s).weather==='sun';
  if(charged?.amount!==1&&!instant)return undefined;
 }
 return rule;
}
export function battleTargetMode(moveId:string):TargetMode{return supportMoves[moveId]?.target??(['hyperspace-fury'].includes(moveId)?'any':['switcheroo','trick','present','pollen-puff','swift'].includes(moveId)?'other':'enemy')}
export function battleMoveTargetEligible(actor:Combatant,target:Combatant,moveId:string,allowImmediateChargeTarget=false,registry?:GameDataRegistry){
 if(target.kind!=='pokemon'||target.deployment!=='active'||target.currentHP<=0||target.id!==actor.id&&!phaseTargetAllowed(target,moveId))return false;
 if(phaseState(actor)&&phaseState(actor)?.moveId!==moveId)return false;
 if(moveId==='curse'&&actor.kind==='pokemon'&&registry){
  const species=registry.getSpecies(actor.pokemon.speciesId);
  return !!species&&(target.id===actor.id||effectivePokemonTypes(actor,species.types).includes('ghost'));
 }
 if(moveId==='assist')return target.id!==actor.id&&target.sideId===actor.sideId;
 if(moveId==='helping-hand')return target.id!==actor.id&&target.sideId===actor.sideId;
 if(moveId==='bestow')return actor.kind==='pokemon'&&actor.id!==target.id&&actor.sideId===target.sideId&&!!actor.pokemon.heldItemId&&!target.pokemon.heldItemId;
 if(moveId==='sky-drop'){const held=actor.modifiers?.find(m=>m.kind==='move-charge'&&m.moveId==='sky-drop');return held?held.amount===1&&target.id===held.targetId&&target.modifiers?.some(m=>m.kind==='grapple'&&m.moveId==='sky-drop'&&m.sourceId===actor.id)===true:target.sideId!==actor.sideId;}
 const charged=actor.kind==='pokemon'?actor.modifiers?.find(m=>(m.kind==='move-charge'||m.kind==='bide'||m.kind==='phase-charge'||m.kind==='vital-throw')&&m.moveId===moveId):undefined;
 if(charged)return charged.amount===1?(areaMoves[moveId]?target.id===actor.id:target.id!==actor.id):target.id===actor.id;
 if(allowImmediateChargeTarget&&moveId==='solar-beam')return true;
 if(allowImmediateChargeTarget&&moveId==='solar-blade')return target.id!==actor.id;
 switch(battleTargetMode(moveId)){
 case 'self':return target.id===actor.id;
 case 'any':return true;
 case 'other':return target.id!==actor.id;
 case 'ally':return target.sideId===actor.sideId;
 default:return target.sideId!==actor.sideId;
 }
}
export function battleMoveTargets(s:EncounterState,actor:Combatant,moveId:string,registry?:GameDataRegistry){const sunnyImmediate=actor.kind==='pokemon'&&!actor.modifiers?.some(m=>m.kind==='move-charge'&&m.moveId===moveId)&&['solar-beam','solar-blade'].includes(moveId)&&environmentAt(s).weather==='sun';if(registry?.getMove(moveId)?.actionKind==='bonus-action'&&terrainPreventsBonusAction(s,actor,registry))return [];return s.combatants.filter(t=>battleMoveTargetEligible(actor,t,moveId,sunnyImmediate,registry)&&!moveRestriction(s,actor,moveId,t.id,!supportMoves[moveId]&&!['string-shot','growl','leer','tail-whip','sand-attack','charm','hypnosis','thunder-wave','supersonic','scary-face','fake-tears','metal-sound','sweet-scent','confide','grass-whistle','lovely-kiss','poison-powder','sleep-powder','sweet-kiss','glare','swagger','venom-drench','mean-look','spider-web','switcheroo','trick'].includes(moveId)))}
