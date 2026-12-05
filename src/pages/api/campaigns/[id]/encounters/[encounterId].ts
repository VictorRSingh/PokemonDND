import { z } from 'zod';
import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { getPersistentEncounter,changePersistentEncounter,setPersistentEncounterArchived } from '@/services/persistent-encounters';
import { executePersistentCombat, v2GridCells, v2MaxPath, v2MaxFaces } from '@/services/persistent-combat';
import {publishRealtimeRevision} from '@/server/realtime-hub';
const actor=z.string().min(1).max(100);
const position=z.object({x:z.number().int(),y:z.number().int(),elevation:z.number().int()}).strict();
const selection=z.discriminatedUnion('kind',[z.object({kind:z.literal('species'),speciesId:actor}).strict(),z.object({kind:z.literal('roster'),pokemonId:idInput}).strict()]);
const policies=z.object({
 allowAdditionalDeployment:z.boolean().optional(),
 bagAccess:z.boolean().optional(),
 activeLimitPerTeam:z.number().int().min(1).max(6).optional(),
 activeLimitPerSide:z.number().int().min(1).max(v2GridCells).optional(),
 spawnCells:z.object({'side-0':z.array(position).max(v2GridCells).optional(),'side-1':z.array(position).max(v2GridCells).optional()}).strict().optional(),
}).strict();
const command=z.union([
 z.object({action:z.literal('move-reaction'),actorId:actor,moveId:actor.optional()}).strict(),
 z.object({action:z.literal('use-potion'),actorId:actor,targetId:actor,item:z.enum(['potion','superpotion','hyperpotion']).optional()}).strict(),
 z.object({action:z.literal('capture'),actorId:actor,targetId:actor,ball:z.enum(['pokeball','greatball','ultraball','hyperball'])}).strict(),
 z.object({action:z.literal('encounter-policy'),policies}).strict(),
 z.object({action:z.literal('replace-fainted'),outgoingId:actor,incomingId:actor,position:position.optional()}).strict(),
 z.object({action:z.literal('resolve-move-switch'),outgoingId:actor,incomingId:actor.optional()}).strict(),
 z.object({action:z.literal('decline-replacement'),outgoingId:actor}).strict(),
 z.object({action:z.literal('deploy'),actorId:actor,incomingId:actor,position}).strict(),z.object({action:z.literal("remove-setup"),actorId:actor}).strict(),z.object({action:z.literal("deploy-setup"),actorId:actor,reserve:z.boolean()}).strict(),z.object({action:z.literal("ready"),ready:z.boolean()}).strict(),z.object({action:z.literal('configure'),difficulty:z.enum(['campaign','easy','normal','hard']).optional(),dice:z.enum(['digital','physical','hybrid']).optional()}).strict(),z.object({action:z.literal('map'),terrain:z.record(z.string(),z.enum(['normal','wall','blocked','difficult','water','hazard']))}).strict(),z.object({action:z.literal('place'),actorId:actor,position}).strict(),z.object({action:z.literal('environment'),weather:z.string().optional(),terrain:z.string().optional(),rounds:z.number().int().min(1).max(100)}).strict(),z.object({action:z.literal('register'),side:z.union([z.literal(0),z.literal(1)]),selection,reserve:z.boolean().optional()}).strict(),z.object({action:z.literal('start')}).strict(),z.object({action:z.literal('attack'),actorId:actor,targetId:actor,targetIds:z.array(actor).min(1).max(6).optional(),moveId:actor,buffChoice:z.string().trim().min(1).max(80).optional(),damageTypeChoice:z.enum(['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy']).optional(),defensiveTypeChoice:z.enum(['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy']).optional(),areaPoint:position.optional()}).strict(),z.object({action:z.enum(['end-turn','dash','dodge','disengage','ai','escape-strings','end-concentration','stand','clear-mud','escape-web','remove-web','warm-up','remove-threads']),actorId:actor}).strict(),z.object({action:z.literal('move'),actorId:actor,mode:z.enum(['walking','swimming','flying']).optional(),path:z.array(position).min(1).max(v2MaxPath),reactions:z.array(z.object({actorId:actor,moveId:actor}).strict()).max(v2MaxPath).optional(),decline:z.boolean().optional()}).strict(),z.object({action:z.literal("switch"),actorId:actor,incomingId:actor}).strict(),z.object({action:z.literal("trainer"),actorId:actor,targetId:actor,kind:z.enum(["attack","potion","help"])}).strict(),z.object({action:z.literal("ruling"),actorId:actor,targetId:actor,moveId:actor,amount:z.number().int().min(0).max(10000),reason:z.string().trim().min(1).max(500)}).strict()]);
const combat=z.object({expectedVersion:z.number().int().min(0).max(2147483647),command,override:z.boolean().optional(),faces:z.array(z.number().int().min(1).max(1000).nullable()).max(v2MaxFaces).optional()}).strict();
const archiveInput=z.object({action:z.enum(['archive','restore']),expectedVersion:z.number().int().min(0).max(2147483647),expectedUpdatedAt:z.string().datetime()}).strict();
const input=z.object({action:z.enum(['pause','resume','terminate']),expectedVersion:z.number().int().min(0).max(2147483647)}).strict();
export default gameApi(['GET','PATCH','POST'],async(req,res,user)=>{
 const id=idInput.parse(req.query.id), encounterId=idInput.parse(req.query.encounterId);
 if(req.method==='GET') {res.status(200).json(await getPersistentEncounter(user,id,encounterId,req.query.preview==='gm'));return;}
 if(req.method==='POST'){const body=combat.parse(req.body);const result=await executePersistentCombat(user,id,encounterId,body.expectedVersion,body.command,body.faces,body.override);if(!("pendingDice" in result))publishRealtimeRevision(id,'battle',result.version,encounterId);res.status("pendingDice" in result?202:200).json(result);return;}
 if(req.body?.action==='archive'||req.body?.action==='restore'){
  const body=archiveInput.parse(req.body);
  const result=await setPersistentEncounterArchived(user,id,encounterId,body.action==='archive',body.expectedVersion,body.expectedUpdatedAt);publishRealtimeRevision(id,'encounter',result.version,encounterId);res.status(200).json(result);return;
 }
 const body=input.parse(req.body);
 const result=await changePersistentEncounter(user,id,encounterId,body.action,body.expectedVersion);publishRealtimeRevision(id,'battle',result.version,encounterId);res.status(200).json(result);
});
