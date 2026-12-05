import type { TrainerSkillModifier, TrainerSkillProfile } from '@/engine/core/trainer-skill';
import type { AdventureEncounterTrigger } from '@/engine/core/adventure-encounter';
import type { RegionMap } from '@/engine/core/region-map';
import type { CampaignStartState } from './campaign-invite-policy';

export type ContinueState = 'draft'|'exploration'|'scene'|'discovered'|'preparation'|'readiness'|'battle'|
  'battle-paused'|'results'|'completed'|'paused'|'closed'|'legacy'|'choose-battle'|'recovery';

export type AdventureBattleOrigin={id:string;runId:string;visitId:string;title:string};

export interface ContinueAdventure {
  campaignId:string;
  revision:number;
  state:ContinueState;
  context?:{title:string;location:string};
  encounter?:{id:string;title:string;trigger:AdventureEncounterTrigger;encounterId?:string;version?:number;
    canPrepare?:boolean;canDecline?:boolean;canSettle?:boolean;opponents?:{name:string;number:number;level:number}[]};
  target?:{kind:'adventure'|'battle'|'results'|'encounters';href:string};
  battles?:{id:string;status:string;href:string}[];
  recovery?:string;
  capabilities:{manager:boolean;owner:boolean;player:boolean};
}

export interface AdventureView {
  next:ContinueAdventure;
  campaign:{name:string;status:string;startedAt:string|null;startState:CampaignStartState;dmMode:string;playMode:string;storyVersion?:'bellwater-v1'};
  trainer:boolean;
  trainerProfiles?:{id:string;name:string;profile:TrainerSkillProfile|null}[];
  definitions:{id:string;title:string;mode:'structured'|'open-ended';chapter:string|null;chapter_id:string|null}[];
  world:null|{
    runId:string; visitId:string; title:string; region:string; location:string; mapProfile?:'bellwater-v1';
    mode:'structured'|'open-ended'; status:'running'|'completed'|'ended'; scene:string; narrative:string;
    actions:{key:string;label:string;kind:'choice'|'skill';dialogue?:{speaker:string;text:string}[];skill?:string;dc?:number;check?:TrainerSkillModifier;
      attempt?:'pending'|'accepted'}[];
    map:RegionMap;
    conclusion?:string;
    encounterChoices?:{key:string;label:string;dialogue?:{speaker:string;text:string}[]}[];
    lastEncounter?:{message:string};
    locations:{key:string;name:string;description:string;visited:boolean}[];
    connections:{key:string;origin:string;destination:string}[];
    objectives:{key:string;title:string;required:boolean;dependsOn?:string[];status:'open'|'completed'|'failed'}[];
    requests:{id:string;kind:'choice'|'travel'|'skill'|'text';label:string;status:string;trainer:string;own:boolean;
      check?:TrainerSkillModifier|null; choiceId?:string;
      outcome:{reason?:string;message?:string;die?:number;modifier?:number;total?:number;dc?:number;success?:boolean;mode?:string;
        ability?:TrainerSkillModifier['ability'];abilityModifier?:number;proficiencyBonus?:number}|null}[];
  };
  journal:{revision:number;kind:string;message:string;createdAt:string}[];
}
