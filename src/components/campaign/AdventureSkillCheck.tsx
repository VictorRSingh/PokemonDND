import { useState } from 'react';
import { GameButton } from '@/components/game/GameUI';
import DiceFace from '@/components/game/DiceFace';
import type { AdventureView } from '@/lib/adventure-view';

type World = NonNullable<AdventureView['world']>;
type SkillAction = World['actions'][number];
type SceneRequest = World['requests'][number];
const abilities = {
  str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma',
};
export const signed = (value:number) => (value>=0?'+':'−')+Math.abs(value);

export default function AdventureSkillCheck({action,request,manual,busy,choose}:{
  action:SkillAction;request?:SceneRequest;manual:boolean;busy:boolean;choose:()=>void;
}){
  const outcome=request?.outcome;
  const resolved=outcome?.die!==undefined;
  const [initialResult]=useState(resolved?request?.id:undefined);
  const check=resolved?request?.check:action.check;
  const ability=outcome?.ability??check?.ability??action.check?.ability;
  const abilityModifier=outcome?.abilityModifier??check?.abilityModifier;
  const proficiency=outcome?.proficiencyBonus??check?.proficiencyBonus;
  const modifier=outcome?.modifier??check?.modifier;
  const difficulty=resolved?outcome.dc:action.dc;
  return <article className="adventure-skill-check" aria-label={action.label}>
    <header>
      <h3>{action.label}</h3>
      {action.skill&&<p>{action.skill}</p>}
    </header>
    <dl className="adventure-skill-facts">
      <div><dt>Ability</dt><dd>{ability?abilities[ability]:'Unavailable'}{abilityModifier!==undefined?' ('+signed(abilityModifier)+')':''}</dd></div>
      <div><dt>Proficiency</dt><dd>{proficiency===undefined?'Unrecorded':proficiency>0?'Trained '+signed(proficiency):'Untrained +0'}</dd></div>
      <div><dt>Difficulty</dt><dd>{difficulty===undefined?'Hidden':'DC '+difficulty}</dd></div>
      <div><dt>Modifier</dt><dd>{modifier===undefined?'Unavailable':signed(modifier)}</dd></div>
    </dl>
    {resolved?<SkillOutcome key={request?.id} outcome={outcome} animate={request?.id!==initialResult}/>
      : action.attempt?<p className="adventure-skill-pending" role="status">
        {action.attempt==='pending'?'Waiting for the GM to resolve this check.':'This trainer has already attempted the check.'}
      </p>
      : <GameButton disabled={busy} onClick={choose}>{manual?'Request check':'Roll d20'}</GameButton>}
  </article>;
}

export function SkillOutcome({outcome,animate=false}:{outcome:SceneRequest['outcome'];animate?:boolean}){
  if(outcome?.die===undefined)return null;
  const modifier=outcome.modifier??0;
  const total=outcome.total??outcome.die+modifier;
  return <div className="adventure-skill-result" role="status" data-success={outcome.success===true}>
    <div className="adventure-skill-roll">
      <DiceFace sides={20} value={outcome.die} className="adventure-skill-die" motion={animate&&outcome.mode!=='manual'?'fast':undefined}/>
      <div><strong>{outcome.success?'Success':'Failure'}</strong>
        <p>{outcome.mode==='manual'?'Physical d20':'d20'} {outcome.die} · Modifier {signed(modifier)}</p>
        <p>Total {total}</p>
      </div>
    </div>
    {outcome.message&&<p>{outcome.message}</p>}
  </div>;
}
