import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { commandInput } from '@/lib/adventure-input';
import { playAdventure } from '@/services/adventure-play';
import { publishRealtimeRevision } from '@/server/realtime-hub';

export default gameApi(['POST'],async(req,res,user)=>{
  const id=idInput.parse(req.query.id),result=await playAdventure(id,user,commandInput.parse(req.body));
  if(typeof result.revision==='number')publishRealtimeRevision(id,'adventure',result.revision);
  res.status(200).json(result);
});
