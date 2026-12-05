import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { definitionInput } from '@/lib/adventure-input';
import { publishAdventure } from '@/services/adventure-authoring';
import {publishRealtimeRevision} from '@/server/realtime-hub';

export default gameApi(['POST'],async(req,res,user)=>{
  const id=idInput.parse(req.query.id),result=await publishAdventure(id,user,definitionInput.parse(req.body));
  if(typeof result.revision==='number')publishRealtimeRevision(id,'adventure',result.revision);
  res.status(201).json(result);
});
