import type { Difficulty } from './combat-ai';
export function parseDifficultyOverride(value:unknown):Difficulty|'campaign'{return value==='easy'||value==='normal'||value==='hard'?value:'campaign';}
export function effectiveDifficulty(campaign:unknown,override:unknown):Difficulty{const selected=parseDifficultyOverride(override);if(selected!=='campaign')return selected;const inherited=parseDifficultyOverride(campaign);return inherited==='campaign'?'normal':inherited;}
