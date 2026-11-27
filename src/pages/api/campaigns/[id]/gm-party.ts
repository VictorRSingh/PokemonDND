import {z} from 'zod';
import {gameApi,ApiError} from '@/lib/game-api';
import {idInput} from '@/lib/game-validation';
import {requireCampaignMember,campaignPermissions} from '@/services/campaign-permissions';
import {listBattleRoster} from '@/services/campaign-characters';

export default gameApi(['GET'],async(req,res,user)=>{
 const id=idInput.parse(req.query.id);
 const access=await requireCampaignMember(user,id);
 const {owner,dm}=campaignPermissions(access);
 if(!owner&&!dm)throw new ApiError(403,'GM permission required');
 const page=z.coerce.number().int().min(0).max(100000).parse(req.query.page??0);
 const rows=await listBattleRoster(user,id,{limit:25,offset:page*24});
 res.status(200).json({rows:rows.slice(0,24),hasMore:rows.length>24,
  scope:access.campaign.playMode==='multiplayer'?'own':'campaign'});
});
