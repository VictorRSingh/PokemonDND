import {z} from 'zod';
import {gameApi} from '@/lib/game-api';
import {idInput} from '@/lib/game-validation';
import {getCaptureBag,claimCaptureKit} from '@/services/capture-inventory';
export default gameApi(['GET','POST'],async(req,res,user)=>{
 const id=idInput.parse(req.query.id);
 if(req.method==='GET'){res.status(200).json(await getCaptureBag(user,id));return;}
 z.object({kind:z.literal('claim-starter-kit')}).strict().parse(req.body);
 res.status(200).json(await claimCaptureKit(user,id));
});
