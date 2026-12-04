import type {CustomSupportDefinition} from './custom-support-types';
import {recycleBerry} from '../../berry-effects';
export const recycle:CustomSupportDefinition={id:'recycle',rule:{range:0,target:'self'},resolve({context,next,caster}){
 caster=recycleBerry(caster,context.s,context.rng,context.registry);
 return {next,caster,recipient:caster,message:'Reapplied the effect of '+caster.consumedHeldItem?.itemId};
}};
