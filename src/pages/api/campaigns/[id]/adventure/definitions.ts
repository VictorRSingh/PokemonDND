import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { definitionInput } from '@/lib/adventure-input';
import { publishAdventure } from '@/services/adventure-authoring';

export default gameApi(['POST'],async(req,res,user)=>{
  res.status(201).json(await publishAdventure(idInput.parse(req.query.id),user,definitionInput.parse(req.body)));
});
