import { gearUp } from './gear-up';
import { magneticFlux } from './magnetic-flux';
import { matBlock } from './mat-block';
import { slackOff } from './slack-off';
import { followMe } from './follow-me';
import { flowerShield } from './flower-shield';
import { laserFocus } from './laser-focus';
import { flatter } from './flatter';
import { playNice } from './play-nice';
import { magnetRise } from './magnet-rise';
import { guardSplit } from './guard-split';
import { guardSwap } from './guard-swap';
import { speedSwap } from './speed-swap';
import { naturesMadness } from './natures-madness';
import { cottonSpore } from './cotton-spore';
import { spotlight } from './spotlight';
import { guillotine } from './guillotine';
import { hornDrill } from './horn-drill';
import { sheerCold } from './sheer-cold';
import { painSplit } from './pain-split';
import { endeavor } from './endeavor';
import { foresight } from './foresight';
import { odorSleuth } from './odor-sleuth';
import { miracleEye } from './miracle-eye';
import { stockpile } from './stockpile';
import { ingrain } from './ingrain';
import { yawn } from './yawn';
import { lockOn } from './lock-on';
import { mindReader } from './mind-reader';
import { aromaticMist } from './aromatic-mist';
import type { CustomSupportDefinition } from './custom-support-types';
import type { SupportRule } from '../../support-moves';

/** Register one move-specific module here; shared effects remain in mechanics/. */
const definitions: readonly CustomSupportDefinition[] = [lockOn,mindReader,aromaticMist,foresight,odorSleuth,miracleEye,stockpile,ingrain,yawn,painSplit,endeavor,guillotine,hornDrill,sheerCold,naturesMadness,cottonSpore,spotlight,laserFocus,flatter,playNice,magnetRise,guardSplit,guardSwap,speedSwap,followMe,flowerShield,slackOff,matBlock,gearUp,magneticFlux];
const byId = new Map(definitions.map(definition=>[definition.id,definition]));
if(byId.size!==definitions.length)throw Error('Duplicate custom support move');
export const customSupportRules: Readonly<Record<string,SupportRule>> = Object.freeze(Object.fromEntries(definitions.map(d=>[d.id,d.rule])));
export function customSupportDefinition(id:string){return byId.get(id)}
