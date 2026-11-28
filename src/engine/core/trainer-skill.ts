import { z } from 'zod';
import { ABILITY_KEYS, type AbilityKey } from '../data/types';
import { getAbilityModifier } from './ability-scores';
import { recordManualD20, rollD20 } from './d20';
import { getProficiencyBonus } from './progression';
import { createRandom } from './random';

export const trainerSkillAbilities = {
  Acrobatics:'dex', 'Animal Handling':'wis', Arcana:'int', Athletics:'str', Deception:'cha',
  History:'int', Insight:'wis', Intimidation:'cha', Investigation:'int', Medicine:'wis', Nature:'int',
  Perception:'wis', Performance:'cha', Persuasion:'cha', Religion:'int', 'Sleight of Hand':'dex',
  Stealth:'dex', Survival:'wis',
} as const satisfies Record<string,AbilityKey>;

export function canonicalTrainerSkill(skill:string) {
  return trainerSkillAbilitiesKeys().find(name => name.toLowerCase() === skill.toLowerCase());
}

const score = z.number().int().min(1).max(30);
export const trainerSkillProfileInput = z.object({
  level:z.number().int().min(1).max(20),
  abilityScores:z.record(z.enum(ABILITY_KEYS),score),
  proficiencies:z.array(z.enum(trainerSkillAbilitiesKeys())).max(18)
    .refine(values=>new Set(values).size===values.length,'Select each proficiency once.'),
}).strict();

function trainerSkillAbilitiesKeys() {
  return Object.keys(trainerSkillAbilities) as (keyof typeof trainerSkillAbilities)[];
}

export type TrainerSkillProfile = z.output<typeof trainerSkillProfileInput>;

export const defaultTrainerSkillProfile:TrainerSkillProfile = {
  level:1, abilityScores:{str:10,dex:10,con:10,int:10,wis:10,cha:10}, proficiencies:[],
};

export function trainerSkillModifier(profile:TrainerSkillProfile,skill:string,authoredAbility?:AbilityKey) {
  const canonical = canonicalTrainerSkill(skill);
  const ability = authoredAbility ?? (canonical ? trainerSkillAbilities[canonical] : 'int');
  const abilityModifier = getAbilityModifier(profile.abilityScores[ability]);
  const proficiencyBonus = canonical && profile.proficiencies.includes(canonical) ? getProficiencyBonus(profile.level) : 0;
  return {ability,abilityModifier,proficiencyBonus,modifier:abilityModifier+proficiencyBonus};
}

export type TrainerSkillModifier = ReturnType<typeof trainerSkillModifier>;

export function resolveTrainerSkill(modifier:number,dc:number,seed:number,face?:number) {
  const roll = face === undefined ? rollD20(modifier,createRandom(seed)) : recordManualD20(modifier,[face]);
  return {die:roll.natural,modifier,total:roll.total,mode:roll.mode,dc,success:roll.total>=dc};
}
