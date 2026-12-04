import type {AttackBreakdown as Evidence} from '@/engine/core/attack-breakdown';
const signed=(n:number)=>n<0?' - '+Math.abs(n):' + '+n;
function Dice({faces,sides,selected}:{faces:readonly number[];sides:number;selected?:number}){
 return <span className="attack-dice">{faces.map((face,i)=><span key={i} className="attack-die" data-sides={sides} data-selected={selected===undefined||selected===i} data-natural={sides===20&&selected===i?face:undefined} aria-label={'d'+sides+' rolled '+face+(selected===i?', selected':'')}>{face}</span>)}</span>;
}
export default function AttackBreakdown({attack,compact=false}:{attack:Evidence;compact?:boolean}){
 if(attack.multiHit){
  const m=attack.multiHit,hits=m.strikes.filter(s=>s.accuracy.hit).length;
  return <section className="attack-breakdown" aria-label="Multi-hit calculation">
   <header><strong>{attack.actor} used {attack.move}</strong><small>Target: {attack.target} | {hits}/{m.strikes.length} strikes hit</small></header>
   {m.strikes.map((strike,i)=><div className="attack-stage" key={i}>
    <strong>Strike {i+1}</strong>
    {m.controlRolls.filter(r=>r.beforeStrike===i+1).map((r,j)=><div key={j}><Dice faces={[r.value]} sides={4}/><small>{r.kind==='count'?'Projectile count: '+r.value:'Combo continues (3 or 4)'}</small></div>)}
    <AttackBreakdown attack={strike} compact/>
   </div>)}
   {m.controlRolls.filter(r=>r.beforeStrike>m.strikes.length).map((r,i)=><div className="attack-stage" key={i}><Dice faces={[r.value]} sides={4}/><small>Combo ended (roll below 3)</small></div>)}
   <footer><div><small>Total calculated damage</small><strong>{m.total}</strong></div><div><small>HP lost</small><strong>{attack.hpLost}</strong></div></footer>
   {attack.hpRestored!==undefined&&<small>HP restored to attacker: {attack.hpRestored}</small>}
 {attack.quickMovement!==undefined&&<small>Moved {attack.quickMovement} ft without opportunity attacks.</small>}
 {attack.temporaryHpLost>0&&<small>Temporary HP absorbed {attack.temporaryHpLost}.</small>}
  </section>;
 }
 const {accuracy:a,damage:d}=attack;
 const selected=a.rolls[a.selectedIndex],final=d?.final??attack.fixedDamage??0;
 return <section className="attack-breakdown" aria-label="Attack calculation">
 {!compact&&<header><strong>{attack.actor} used {attack.move}</strong><small>Target: {attack.target}</small></header>}
 <div className="attack-stage"><span className="attack-stage-label">1. Accuracy</span>{attack.automaticHit?<small>Automatic hit{a.critical?' (critical damage)':''}</small>:<><div><Dice faces={a.rolls} sides={20} selected={a.selectedIndex}/>{a.bonusDice?.map((b,i)=><span key={i}><Dice faces={[b.value]} sides={b.sides}/><small>{b.label}</small></span>)}<strong>{selected}{signed(a.modifier)}{a.bonusDice?.map(b=>signed(b.value)).join('')} = {a.total} vs AC {a.ac}</strong></div><small>{a.condition==='normal'?'':a.condition+' | '}{a.hit?a.critical?'Critical hit':'Hit':'Miss'}</small></>}</div>
 {a.hit&&d?<><div className="attack-stage"><span className="attack-stage-label">{d.rolls.length?"2. Damage dice":"2. Formula damage"}</span>{d.rolls.map((roll,i)=><div key={i} data-discarded={i!==d.selectedIndex}><Dice faces={roll.faces} sides={roll.sides}/><strong>{roll.faces.join(' + ')}{signed(roll.modifier)} = {roll.total}</strong>{d.rolls.length>1&&<small>{i===d.selectedIndex?'Selected lower damage roll':'Discarded damage roll'}</small>}</div>)}<small>{d.rolls.length?(a.critical?'Critical hit: doubled damage dice. ':'')+'Damage bonus includes applicable move and ability modifiers. ':a.critical?'Critical hit: doubled formula damage. ':'No damage dice required. '}Subtotal: {d.subtotal}</small></div>
 <div className="attack-stage"><span className="attack-stage-label">3. Type effectiveness</span><strong>{d.subtotal}{d.preTypeMultiplier?' x '+d.preTypeMultiplier:''} × {d.typeMultiplier} = {d.afterType}</strong><small>{d.typeMultiplier===2?'Super effective':d.typeMultiplier===0.5?'Resisted':d.typeMultiplier===0?'Immune':'Neutral'}</small>{d.final+(attack.defenseReduction??0)!==d.afterType&&<small>Other battle effects adjusted damage to {d.final+(attack.defenseReduction??0)}.</small>}</div></>:a.hit?<div className="attack-stage"><span className="attack-stage-label">2. Fixed damage</span><strong>{final}</strong></div>:null}
 {attack.defenseReduction!==undefined&&attack.defenseReduction>0&&<div className="attack-stage"><span className="attack-stage-label">Temporary defenses</span><strong>{final+attack.defenseReduction} - {attack.defenseReduction} = {final}</strong></div>}
 {attack.effectText&&<div className="attack-stage"><span className="attack-stage-label">Move effect</span><strong>{attack.effectText}</strong></div>}
 <footer><div><small>Calculated damage</small><strong>{final}</strong></div><div><small>HP lost</small><strong>{attack.hpLost}</strong></div></footer>
 {attack.hpRestored!==undefined&&<small>HP restored to attacker: {attack.hpRestored}</small>}
 {attack.temporaryHpLost>0&&<small>Temporary HP absorbed {attack.temporaryHpLost}.</small>}
 {attack.recoilDamage!==undefined&&<small>Attacker recoil: {attack.recoilDamage} typeless damage.</small>}
 {final>attack.hpLost+attack.temporaryHpLost&&<small>{final-attack.hpLost-attack.temporaryHpLost} excess damage beyond remaining HP.</small>}
 </section>;
}
