import { z } from 'zod';
import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { createPersistentEncounter,listPersistentEncounters,encounterOverview } from '@/services/persistent-encounters';
import {publishRealtimeRevision} from '@/server/realtime-hub';
const input=z.object({kind:z.enum(['wild','trainer','gym','boss','raid','pvp','custom'])}).strict();
export default gameApi(['GET','POST'],async(req,res,user)=>{
 const id=idInput.parse(req.query.id);
 if(req.method==='GET') {const archived=req.query.archived==='1';const gm=archived||req.query.overview==='gm';
  const result=(req.query.overview==='1'||gm)
   ?await encounterOverview(user,id,z.coerce.number().int().min(0).max(100000).parse(req.query.page??0),gm,archived)
   :await listPersistentEncounters(user,id);
  res.status(200).json(result);return;}
 const result=await createPersistentEncounter(user,id,input.parse(req.body).kind);
 publishRealtimeRevision(id,'encounter',result.version,result.id);
 res.status(201).json(result);
});
