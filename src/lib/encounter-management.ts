import {isEncounterId,savedBattleHref,type SavedEncounter} from './campaign-adventure';

export type ManagedEncounter=SavedEncounter&{
 version:number;updatedAt:string;kind:string;battlefield:string;round?:number;combatants:number;modelVersion?:1|2;
 readiness:{total:number;ready:number}|null;canManage:boolean;
};
export type EncounterOverview={
 campaignName:string;isPlayer:boolean;manager:boolean;campaignActive:boolean;canCreate:boolean;
 counts:{preparing:number;ongoing:number;completed:number};hasMore:boolean;encounters:ManagedEncounter[];
};
export function creationBlock(campaignActive:boolean,canCreate:boolean){
 return !campaignActive?'New encounters can only be created while the campaign is active.':!canCreate?'Your campaign role does not allow encounter creation.':undefined;
}
export function createdEncounterHref(campaignId:string,value:unknown){
 const record=value as {id?:unknown;campaignId?:unknown;status?:unknown}|null;
 return record?.campaignId===campaignId&&record.status==='setup'&&isEncounterId(record.id)?savedBattleHref(campaignId,record.id):undefined;
}
export function isAmbiguousCreationStatus(status:number){
 return status>=500||status===408||status<400;
}
