import type {AreaRule} from '../../area-moves';
import type {EncounterState,PokemonCombatant} from '../../types';
import type {GameDataRegistry} from '../../../data/registry';
import {diceOwner,type RandomSource} from '../../random';
import {protectedBy} from '../../concentration';
import {inflictStatus} from '../mechanics';
import {grantTimed,throughNextTurn} from './timed-effects';
export function applyAreaRider(p:PokemonCombatant,owner:PokemonCombatant,state:EncounterState,rule:AreaRule,rng:RandomSource,registry:GameDataRegistry){
 const round=state.turn!.round;
 switch(rule.rider){
 case 'ac-penalty':return protectedBy(p,'mist')?p:grantTimed(p,{kind:'clanging-scales',amount:1,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true},false);
 case 'expose':return protectedBy(p,'mist')?p:grantTimed(p,{kind:'area-exposed',sourceId:owner.id,expiresRound:round+2},false);
 case 'blind':return protectedBy(p,'safeguard')?p:throughNextTurn(p,state,'flash-blind');
 case 'screech':
 case 'tearful-look':{
  const kind=rule.rider;
  const same=(p.modifiers??[]).filter(m=>m.kind===kind);
  if(protectedBy(p,'mist')||same.length>=5)return p;
  return grantTimed(p,{kind,sourceId:owner.id,expiresRound:round+10,expiresOnTurn:true},false);
 }
 case 'tri-status':{
  let face=diceOwner(p.name,'Tri Attack d4',()=>rng.nextInt(1,4));
  while(face===4)face=diceOwner(p.name,'Tri Attack reroll d4',()=>rng.nextInt(1,4));
  return inflictStatus(p,(['burned','frozen','paralyzed'] as const)[face-1],owner.id,state,registry);
 }
 case 'flinch-duration':{
  const affected=inflictStatus(p,'flinched',owner.id,state,registry);
  if(affected===p)return p;
  const rounds=diceOwner(p.name,'Eerie Impulse duration d4',()=>rng.nextInt(1,4));
  return {...affected,volatile:affected.volatile.map(m=>m.kind==='flinched'?{...m,remainingRounds:rounds}:m)};
 }
 default:return p;
 }
}
