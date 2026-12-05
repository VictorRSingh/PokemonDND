import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { lifecycleInput } from '@/lib/adventure-input';
import { lifecycleCommand } from '@/services/adventure-lifecycle';
import {publishRealtimeRevision} from '@/server/realtime-hub';

export default gameApi(['POST'],async(req,res,user)=>{
  const id=idInput.parse(req.query.id),result=await lifecycleCommand(id,user,lifecycleInput.parse(req.body));
  if(typeof result.revision==='number')publishRealtimeRevision(id,'adventure',result.revision);
  res.status(200).json(result);
});
