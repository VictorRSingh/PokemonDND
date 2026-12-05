import type {NextApiRequest,NextApiResponse} from 'next';
import {z} from 'zod';
import {gameApi} from '@/lib/game-api';
import {worldPresenceCommand} from '@/lib/world-presence-input';
import {moveWorldPresence,readWorldPresence} from '@/services/world-presence';
const idSchema=z.string().uuid();
export default gameApi(['GET','POST'],async(req:NextApiRequest,res:NextApiResponse,user)=>{
  const id=idSchema.parse(req.query.id);
  if(req.method==='GET'){const pokemonId=typeof req.query.pokemonId==='string'?z.string().uuid().parse(req.query.pokemonId):undefined;res.status(200).json(await readWorldPresence(id,user,pokemonId));return;}
  res.status(200).json(await moveWorldPresence(id,user,worldPresenceCommand.parse(req.body)));
});
