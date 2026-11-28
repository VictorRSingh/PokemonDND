import { z } from 'zod';
import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { getAdventure } from '@/services/adventure-read';

export default gameApi(['GET'],async(req,res,user)=>{
  const after=z.coerce.number().int().min(0).max(2147483647).optional().parse(req.query.afterEvent);
  res.status(200).json(await getAdventure(idInput.parse(req.query.id),user,after));
});
