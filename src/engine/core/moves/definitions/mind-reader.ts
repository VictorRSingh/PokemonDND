import type { CustomSupportDefinition } from './custom-support-types';
import { prepareAim } from '../mechanics/aiming';

export const mindReader: CustomSupportDefinition = {
 id: 'mind-reader',
 rule: {range:0,target:'self',effect:'aim'},
 resolve: effect=>prepareAim(effect,'mind-reader')
};
