import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { commandInput } from '@/lib/adventure-input';
import { playAdventure } from '@/services/adventure-play';

export default gameApi(['POST'],async(req,res,user)=>{
  res.status(200).json(await playAdventure(idInput.parse(req.query.id),user,commandInput.parse(req.body)));
});
