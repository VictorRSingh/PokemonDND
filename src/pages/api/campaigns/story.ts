import {z} from 'zod';
import {gameApi} from '@/lib/game-api';
import {createStory,storyStarterCatalog} from '@/services/story';
const input=z.object({requestId:z.string().uuid(),name:z.string().trim().min(1).max(100),trainer:z.string().trim().min(1).max(100),starter:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(72)}).strict();
export default gameApi(['GET','POST'],async(req,res,user)=>{if(req.method==='GET'){res.status(200).json({starters:storyStarterCatalog()});return;}res.status(201).json(await createStory(user,input.parse(req.body)));});
