import { z } from 'zod';
import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { continueAdventure } from '@/services/adventure-read';

export default gameApi(['GET'],async(req,res,user)=>{
  const page=z.coerce.number().int().min(0).max(100000).default(0).parse(req.query.page);
  res.status(200).json(await continueAdventure(idInput.parse(req.query.id),user,page));
});
