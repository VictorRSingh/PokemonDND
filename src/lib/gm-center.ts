import type {EncounterOverview,ManagedEncounter} from './encounter-management';
export const gmSections=['overview','encounters','bestiary','party','settings','live'] as const;
export type GMSection=typeof gmSections[number];
export type GMEncounter=ManagedEncounter&{owned:boolean;archivedAt:string|null;cancelled:boolean;archiveEligible:boolean;difficultyOverride:'campaign'|'easy'|'normal'|'hard'};
export type GMOverview=Omit<EncounterOverview,'encounters'>&{
 encounters:GMEncounter[];activeCount:number;archivedCount:number;trainerCount?:number;dmMode:'automated'|'human'|'assisted';
 difficulty:'easy'|'normal'|'hard'|'custom';owner:boolean;ownerPlays:boolean;playMode:'solo'|'multiplayer';importPolicy:string;
};
export function removalBlock(row:GMEncounter){
 if(!row.owned||!row.canManage)return 'Archiving requires encounter ownership and management permission.';
 if(row.status==='active')return 'An in-progress encounter cannot be archived.';
 if(row.status==='paused')return 'A paused encounter cannot be archived.';
 if(!row.archiveEligible)return 'The encounter lifecycle could not be verified. Refresh before trying again.';
 return null;
}
