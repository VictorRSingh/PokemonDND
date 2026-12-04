import { type DamageHistoryRule } from "../damage-history";
import { type BoostDiceRule } from "../special-moves";
import type { MultiHitRule } from "../multi-hit";
import { multiHitMoves } from "../multi-hit";
import { compiledDirectMoves } from "../compiled-direct-moves";
import { type ConditionalDamage } from "../conditional-damage";
import { nextOffensePenalty, type NextRollKind } from "../next-attack-effects";
import type { AbilityKey, DamageType } from "../../data/types";
import type { NonvolatileStatus } from "../types";
import { multiTargetDirectRules } from './multi-target';

export const handlers:Readonly<Record<string,{range:number;dice:readonly string[];type:DamageType;charge?:boolean;delayedAttack?:boolean;bide?:boolean;approach?:{distance:number;targetRange?:number};sunDoubleMove?:boolean;saveMargin?:number;hyperspaceFury?:boolean;loyaltyBonus?:'positive'|'negative';damageFormula?:'target-level'|'user-level-dice'|'actor-hp'|'bide';damageHistory?:DamageHistoryRule;recharge?:'attacks'|'same-move';push?:number;boostDice?:BoostDiceRule;repeatDamage?:'echoed-voice'|'power-up-punch';itemEffect?:'steal'|'steal-on-failed-save'|'remove'|'swap-on-hit'|'swap-on-failed-save';noMoveBonus?:boolean;drain?:boolean|number;groundRaised?:boolean;proneThreshold?:number;largeTargetDice?:boolean;beforeTurnOnly?:boolean;mudPenalty?:boolean;trap?:'grapple'|'restrain'|'anchor'|'switch-lock';repeat?:string;rounds?:number;stockpile?:boolean;chain?:number;ignoreDefense?:boolean;bypassAvoidance?:boolean;speedTier?:boolean;selfEffect?:'v-create'|'superpower'|'hammer-slow'|'close-combat';timedHit?:'shadow-ball'|'attack-disadvantage'|'mud-shot'|'crush-claw'|'flame-charge'|'fell-stinger';timedThreshold?:number;ppDamage?:boolean;present?:boolean;pollenPuff?:boolean;petalDance?:boolean;infestation?:boolean;stormThrow?:boolean;binding?:'electroweb'|'glaciate'|'toxic-thread';highHpProficiency?:boolean;targetMovePower?:boolean;doublePoison?:boolean;freezeDry?:boolean;ignoreAbilities?:boolean;saveNoHalf?:boolean;randomStatus?:boolean;wakeTarget?:boolean;weatherRoll?:boolean;sizeBonus?:boolean;guaranteed?:boolean;ignoreACBoosts?:boolean;allScoreBoost?:boolean;allScoreRounds?:number;statusOnly?:boolean;requiresSleep?:boolean;preserveSleep?:boolean;thawUser?:boolean;nonlethal?:boolean;missDamage?:number;permanentPenalty?:{kind:'ac'|'attack';threshold:number};save?:{ability:AbilityKey;kind:NonvolatileStatus|import('../types').VolatileStatus|'next-attack-disadvantage'|typeof nextOffensePenalty|'restrain'|'prone'|'acid-spray'|'ability-suppression'|'snarl'|'fire-lash'|'none';mode:'damage'|'on-hit'|'on-approach'};conditional?:ConditionalDamage;recoil?:number;nextRoll?:NextRollKind;nextThreshold?:number;criticalThreshold?:number;multi?:MultiHitRule;status?:{kind:NonvolatileStatus|import('../types').VolatileStatus|'ability-suppression';threshold:number;threshold17?:number;secondary?:NonvolatileStatus|import('../types').VolatileStatus;onMiss?:boolean}}>>=Object.freeze({pound:{range:5,dice:['1d6','1d12','2d8','4d6'],type:'normal'},peck:{range:5,dice:['1d6','1d10','2d8','5d4'],type:'flying'},'wing-attack':{range:5,dice:['1d10','2d8','5d4','4d8'],type:'flying'},cut:{range:5,dice:['1d8','2d6','4d4','3d10'],type:'normal'},scratch:{range:5,dice:['1d6','1d12','2d8','4d6'],type:'normal'},tackle:{range:5,dice:['1d6','1d10','2d8','5d4'],type:'normal'},'vine-whip':{range:15,dice:['1d6','1d12','2d8','4d6'],type:'grass'},'water-gun':{range:40,dice:['1d6','1d12','2d8','4d6'],type:'water'},ember:{range:60,dice:['1d6','1d12','2d8','4d6'],type:'fire',status:{kind:'burned',threshold:19}},
 'thunder-shock':{range:20,dice:['1d6','1d12','2d8','4d6'],type:'electric'},gust:{range:40,dice:['1d6','1d12','2d8','4d6'],type:'flying'},'fairy-wind':{range:30,dice:['1d6','1d12','2d8','4d6'],type:'fairy'},
 bite:{range:5,dice:['1d10','2d8','5d4','4d8'],type:'dark',status:{kind:'flinched',threshold:19}},astonish:{range:20,dice:['1d6','1d10','2d8','5d4'],type:'ghost',status:{kind:'flinched',threshold:15}},'poison-sting':{range:5,dice:['1d4','1d6','1d8','2d6'],type:'poison',status:{kind:'poisoned',threshold:18}},confusion:{range:50,dice:['1d8','2d6','4d4','3d10'],type:'psychic',status:{kind:'confused',threshold:15}},'powder-snow':{range:40,dice:['1d6','1d12','2d8','4d6'],type:'ice',status:{kind:'frozen',threshold:18}},lick:{range:5,dice:['1d6','1d10','2d8','5d4'],type:'ghost',status:{kind:'paralyzed',threshold:18}},'low-kick':{range:5,dice:['1d8','1d10','2d8','5d4'],type:'fighting',status:{kind:'flinched',threshold:19}},spark:{range:5,dice:['1d10','2d8','5d4','4d8'],type:'electric',status:{kind:'paralyzed',threshold:18}},
 ...multiHitMoves,
 'bug-bite':{range:5,type:'bug',dice:['1d10','2d8','5d4','4d8']},
 pluck:{range:5,type:'flying',dice:['1d10','2d8','5d4','4d8']},
 fling:{range:60,type:'dark',dice:['1d4','1d4','1d4','1d4']},
 'dragon-ascent':{range:100,type:'flying',dice:['5d6','3d8','4d10','7d8'],hyperspaceFury:true},
 'sky-drop':{range:5,type:'flying',dice:['2d10','3d8','4d10','7d8']},
 'dragon-hammer':{range:5,type:'dragon',dice:['2d8','2d10','3d10','4d12']},
 outrage:{range:5,type:'dragon',dice:['1d6','1d8','1d10','1d12'],guaranteed:true},
 'future-sight':{range:30,type:'psychic',dice:['2d10','3d8','4d10','7d8'],charge:true},
 'swords-dance':{range:30,type:'normal',dice:['2d6','2d6','2d6','2d6'],charge:true},
 round:{range:40,type:'normal',dice:['1d10','2d10','3d10','4d10'],save:{ability:'wis',kind:'none',mode:'damage'},saveNoHalf:true},
 'circle-throw':{range:5,type:'fighting',dice:['1d10','2d8','5d4','4d8']},
 'dragon-tail':{range:5,type:'dragon',dice:['1d10','2d8','5d4','4d8'],save:{ability:'con',kind:'none',mode:'damage'},saveNoHalf:true},
 'u-turn':{range:5,type:'bug',dice:['1d12','2d8','2d12','6d6']},
 'volt-switch':{range:5,type:'electric',dice:['1d12','2d8','2d12','6d6']},
 'spectral-thief':{range:100,type:'ghost',dice:['4d6','2d10','3d10','4d12']},
 'pay-day':{range:5,type:'normal',dice:['1d6','1d12','2d8','4d6']},
 'signal-beam':{range:80,type:'bug',dice:['1d12','2d8','2d12','6d6'],status:{kind:'confused',threshold:19}},
 belch:{range:15,type:'poison',dice:['2d10','3d8','4d10','7d8'],save:{ability:'con',kind:'none',mode:'damage'}},
 incinerate:{range:50,type:'fire',dice:['1d10','2d8','5d4','4d8']},
 'natural-gift':{range:40,type:'normal',dice:['1d12','2d8','2d12','6d6']},
 'super-fang':{range:5,type:'normal',dice:['2d6','2d8','4d6','6d6']},
 'leech-seed':{range:80,type:'grass',dice:[],statusOnly:true},
 'vital-throw':{range:5,type:'fighting',dice:['1d12','2d8','2d12','6d6'],charge:true},
 bounce:{range:80,type:'flying',dice:['2d6','2d8','4d6','6d6'],charge:true,status:{kind:'paralyzed',threshold:15}},
 dig:{range:80,type:'ground',dice:['2d6','2d8','4d6','6d6'],charge:true},
 dive:{range:80,type:'water',dice:['2d6','2d8','4d6','6d6'],charge:true},
 fly:{range:80,type:'flying',dice:['2d8','2d10','3d10','4d12'],charge:true},
 'phantom-force':{range:5,type:'ghost',dice:['2d8','2d10','3d10','4d12'],charge:true,bypassAvoidance:true},
 'shadow-force':{range:80,type:'ghost',dice:['4d6','5d6','6d8','6d12'],charge:true,bypassAvoidance:true},
 'sky-uppercut':{range:30,type:'fighting',dice:['2d6','2d8','4d6','6d6']},
 'hyperspace-hole':{range:40,type:'psychic',dice:['2d6','2d8','4d6','6d6'],guaranteed:true,bypassAvoidance:true},
 'multi-attack':{range:5,type:'normal',dice:['2d8','2d10','3d10','4d12']},
 'revelation-dance':{range:5,type:'normal',dice:['2d8','2d10','3d10','4d12']},
 'beat-up':{range:5,type:'dark',dice:['1d6','1d6','1d6','1d6'],multi:{kind:'roster',moveBonus:true}},
 ...compiledDirectMoves,
 ...multiTargetDirectRules,
 'sludge-bomb':{range:40,dice:['2d8','2d10','3d10','4d12'],type:'poison'},
 'spider-web':{range:40,dice:['1d4','1d4','1d4','1d4'],type:'bug'},
 'fire-spin':{range:40,type:'fire',dice:['1d6','1d10','2d8','5d4']},
 ...{"aqua-tail":{"range":5,"type":"water","dice":["2d8","2d10","3d10","4d12"]},"heart-stamp":{"range":5,"type":"psychic","dice":["1d10","2d8","5d4","4d8"]},"hyper-voice":{"range":30,"type":"normal","dice":["2d8","2d10","3d10","4d12"]},"leafage":{"range":40,"type":"grass","dice":["1d6","1d12","2d8","4d6"]},"mega-kick":{"range":5,"type":"normal","dice":["2d10","3d8","4d10","7d8"]},"mega-punch":{"range":5,"type":"normal","dice":["2d6","2d8","4d6","6d6"]},"power-gem":{"range":40,"type":"rock","dice":["2d6","2d8","4d6","6d6"]},"power-whip":{"range":5,"type":"grass","dice":["2d10","3d8","4d10","7d8"]},"psyshock":{"range":30,"type":"psychic","dice":["2d6","2d8","4d6","6d6"]},"psystrike":{"range":30,"type":"psychic","dice":["2d6","2d12","4d8","8d6"]},"rock-throw":{"range":100,"type":"rock","dice":["1d8","2d6","4d4","3d10"]},"seed-bomb":{"range":30,"type":"grass","dice":["2d6","2d8","4d6","6d6"]},"slam":{"range":5,"type":"normal","dice":["2d6","2d8","4d6","6d6"]},"steel-wing":{"range":5,"type":"steel","dice":["1d12","2d8","2d12","6d6"]}},
 ...{"bubble-beam":{"range":80,"type":"water","dice":["1d10","2d8","5d4","4d8"]},"dragon-claw":{"range":5,"type":"dragon","dice":["2d6","2d8","4d6","6d6"]},"dragon-pulse":{"range":50,"type":"dragon","dice":["2d6","2d8","4d6","6d6"]},"x-scissor":{"range":5,"type":"bug","dice":["2d6","2d8","4d6","6d6"]},"air-cutter":{"range":30,"type":"flying","dice":["1d10","2d8","5d4","4d8"],"criticalThreshold":19},"karate-chop":{"range":5,"type":"fighting","dice":["1d8","2d6","4d4","3d10"],"criticalThreshold":19},"night-slash":{"range":5,"type":"dark","dice":["1d12","2d8","2d12","6d6"],"criticalThreshold":19},"psycho-cut":{"range":30,"type":"psychic","dice":["1d12","2d8","2d12","6d6"],"criticalThreshold":19},"razor-leaf":{"range":80,"type":"grass","dice":["1d8","2d6","4d4","3d10"],"criticalThreshold":19},"slash":{"range":5,"type":"normal","dice":["1d12","2d8","2d12","6d6"],"criticalThreshold":19},"cross-poison":{"range":5,"type":"poison","dice":["1d12","2d8","2d12","6d6"],"criticalThreshold":19,"status":{"kind":"poisoned","threshold":19}},"dark-pulse":{"range":30,"type":"dark","dice":["2d6","2d8","4d6","6d6"],"status":{"kind":"flinched","threshold":17}},"iron-head":{"range":5,"type":"steel","dice":["2d6","2d8","4d6","6d6"],"status":{"kind":"flinched","threshold":16}},"poison-jab":{"range":5,"type":"poison","dice":["2d6","2d8","4d6","6d6"],"status":{"kind":"poisoned","threshold":16}},"thunderbolt":{"range":60,"type":"electric","dice":["2d8","2d10","3d10","4d12"],"status":{"kind":"paralyzed","threshold":19}},"water-pulse":{"range":30,"type":"water","dice":["1d10","2d8","5d4","4d8"],"status":{"kind":"confused","threshold":17}}},
 'smack-down':{range:80,dice:['1d8','2d6','4d4','3d10'],type:'rock',groundRaised:true},
 'string-shot':{range:60,dice:['1d4','1d4','1d4','1d4'],type:'bug'},
 'quick-attack':{range:5,noMoveBonus:true,dice:['1d4','1d6','1d8','1d10'],type:'normal'},
 'hidden-power':{range:30,dice:['1d10','2d8','5d4','4d8'],type:'normal'},
 'charge-beam':{range:80,dice:['1d8','2d6','4d4','3d10'],type:'electric'},'fake-out':{range:5,dice:['1d6','1d12','2d8','4d6'],type:'normal',status:{kind:'flinched',threshold:1}},'feint-attack':{range:5,dice:['1d10','2d8','5d4','4d8'],type:'dark'},
 absorb:{range:5,dice:['1d4','2d4','1d12','4d4'],type:'grass',drain:true},'mega-drain':{range:50,dice:['1d6','1d12','2d8','4d6'],type:'grass',drain:true},'giga-drain':{range:50,dice:['2d6','2d8','2d12','6d6'],type:'grass',drain:true},'leech-life':{range:5,dice:['2d6','2d8','4d6','6d6'],type:'bug',drain:true},'drain-punch':{range:5,dice:['1d12','2d8','2d12','6d6'],type:'fighting',drain:true},'horn-leech':{range:5,dice:['1d12','2d8','2d12','6d6'],type:'grass',drain:true},'draining-kiss':{range:5,dice:['1d8','2d6','4d4','3d10'],type:'fairy',drain:true},
 bide:{range:50,dice:['1d1','1d1','1d1','1d1'],type:'typeless',damageFormula:'bide'},
 'doom-desire':{range:30,dice:['2d12','3d10','7d6','8d8'],type:'typeless',delayedAttack:true}
});

export const statusSaves:Readonly<Record<string,{range:number;ability:AbilityKey;kind:NonvolatileStatus|import('../types').VolatileStatus}>>={tickle:{range:5,ability:'con',kind:'flinched'},hypnosis:{range:30,ability:'wis',kind:'asleep'},'thunder-wave':{range:60,ability:'con',kind:'paralyzed'},supersonic:{range:40,ability:'wis',kind:'confused'},'scary-face':{range:60,ability:'wis',kind:'paralyzed'},confide:{range:40,ability:'wis',kind:'confused'},'grass-whistle':{range:30,ability:'wis',kind:'asleep'},'lovely-kiss':{range:60,ability:'cha',kind:'asleep'},'poison-powder':{range:40,ability:'con',kind:'poisoned'},'sleep-powder':{range:40,ability:'con',kind:'asleep'},'sweet-kiss':{range:5,ability:'cha',kind:'confused'},glare:{range:100,ability:'wis',kind:'paralyzed'},swagger:{range:40,ability:'wis',kind:'confused'},'venom-drench':{range:20,ability:'con',kind:'poisoned'}};

export const debuffs: Readonly<Record<string,number>>={growl:100,leer:60,"tail-whip":100,"sand-attack":30,charm:80,"fake-tears":50,"metal-sound":50,"sweet-scent":30,"mean-look":50};
export type DirectMoveRule = (typeof handlers)[string];
