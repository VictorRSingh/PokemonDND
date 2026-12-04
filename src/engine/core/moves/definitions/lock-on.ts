import type { CustomSupportDefinition } from './custom-support-types';
import { prepareAim } from '../mechanics/aiming';

export const lockOn: CustomSupportDefinition = {
 id: 'lock-on',
 rule: {range:60,target:'other',effect:'aim'},
 resolve: effect=>prepareAim(effect,'lock-on')
};
