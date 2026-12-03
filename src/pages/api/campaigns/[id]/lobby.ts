import {gameApi} from '@/lib/game-api';
import {idInput} from '@/lib/game-validation';
import {lobbyInput} from '@/lib/adventure-lobby-input';
import {getAdventureLobby,lobbyCommand} from '@/services/adventure-lobby';
export default gameApi(['GET','POST'],async(req,res,user)=>{
 const id=idInput.parse(req.query.id);
 res.status(200).json(req.method==='GET'?await getAdventureLobby(id,user):await lobbyCommand(id,user,lobbyInput.parse(req.body)));
});
