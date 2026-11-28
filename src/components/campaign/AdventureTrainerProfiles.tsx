import { useState } from 'react';
import { ABILITY_KEYS } from '@/engine/data/types';
import { defaultTrainerSkillProfile, trainerSkillAbilities, trainerSkillProfileInput } from '@/engine/core/trainer-skill';
import { GameButton } from '@/components/game/GameUI';
import type { AdventureView } from '@/lib/adventure-view';
import type { LifecycleInput } from '@/lib/adventure-input';

export default function AdventureTrainerProfiles({trainers,busy,save}:{
  trainers:NonNullable<AdventureView['trainerProfiles']>;busy:boolean;
  save:(command:LifecycleInput['command'])=>Promise<boolean>;
}){
  const [selected,setSelected]=useState('');
  const [feedback,setFeedback]=useState('');
  const trainer=trainers.find(item=>item.id===selected)??trainers[0];
  if(!trainer)return null;
  const profile=trainer.profile??defaultTrainerSkillProfile;
  return <details className="campaign-panel">
    <summary>Trainer skill profiles</summary>
    <form className="adventure-form" key={trainer.id} onSubmit={async event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      const parsed=trainerSkillProfileInput.safeParse({
        level:Number(form.get('level')),
        abilityScores:Object.fromEntries(ABILITY_KEYS.map(key=>[key,Number(form.get(key))])),
        proficiencies:form.getAll('proficiency'),
      });
      if(!parsed.success){setFeedback('Check the level, ability scores and selected proficiencies.');return;}
      if(await save({kind:'trainer-profile',trainerId:trainer.id,profile:parsed.data}))setFeedback('Trainer profile saved.');
    }}>
      <label>Campaign trainer <select value={trainer.id} onChange={event=>{setSelected(event.target.value);setFeedback('');}}>
        {trainers.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      {!trainer.profile&&<p>This trainer uses the default level-one scores and has no recorded skill proficiencies.</p>}
      <div className="adventure-roll-controls">
        <label>Level<input name="level" type="number" required min={1} max={20} defaultValue={profile.level}/></label>
        {ABILITY_KEYS.map(key=><label key={key}>{key.toUpperCase()}<input name={key} type="number" required min={1} max={30}
          defaultValue={profile.abilityScores[key]}/></label>)}
      </div>
      <fieldset className="adventure-proficiencies"><legend>Skill proficiencies</legend>
        {Object.keys(trainerSkillAbilities).map(skill=><label key={skill}><input type="checkbox" name="proficiency" value={skill}
          defaultChecked={profile.proficiencies.some(trained=>trained===skill)}/>{skill}</label>)}
      </fieldset>
      {feedback&&<p role="status">{feedback}</p>}
      <GameButton type="submit" disabled={busy}>Save trainer profile</GameButton>
    </form>
  </details>;
}
