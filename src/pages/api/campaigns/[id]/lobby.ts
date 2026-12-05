import {gameApi} from '@/lib/game-api';
import {idInput} from '@/lib/game-validation';
import {lobbyInput} from '@/lib/adventure-lobby-input';
import {getAdventureLobby,lobbyCommand} from '@/services/adventure-lobby';
import {publishRealtimeRevision} from '@/server/realtime-hub';
export default gameApi(['GET','POST'],async(req,res,user)=>{
 const id=idInput.parse(req.query.id);
 if(req.method==='GET'){res.status(200).json(await getAdventureLobby(id,user));return;}
 const result=await lobbyCommand(id,user,lobbyInput.parse(req.body));
 if(typeof result.revision==='number')publishRealtimeRevision(id,'lobby',result.revision);
 res.status(200).json(result);
});
