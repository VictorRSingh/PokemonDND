import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { lifecycleInput } from '@/lib/adventure-input';
import { lifecycleCommand } from '@/services/adventure-lifecycle';

export default gameApi(['POST'],async(req,res,user)=>{
  res.status(200).json(await lifecycleCommand(idInput.parse(req.query.id),user,lifecycleInput.parse(req.body)));
});
