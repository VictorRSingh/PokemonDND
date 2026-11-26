import { z } from 'zod';
import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { createPersistentEncounter,listPersistentEncounters } from '@/services/persistent-encounters';
const input=z.object({kind:z.enum(['wild','trainer','gym','boss','raid','pvp','custom'])}).strict();
export default gameApi(['GET','POST'],async(req,res,user)=>{
 const id=idInput.parse(req.query.id);
 if(req.method==='GET') {res.status(200).json(await listPersistentEncounters(user,id));return;}
 res.status(201).json(await createPersistentEncounter(user,id,input.parse(req.body).kind));
});
