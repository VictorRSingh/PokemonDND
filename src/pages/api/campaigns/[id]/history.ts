import {desc,eq} from 'drizzle-orm';
import {db} from '@/db';
import {campaignEncounterHistory as history} from '@/db/schema/campaigns';
import {gameApi} from '@/lib/game-api';
import {idInput} from '@/lib/game-validation';
import {requireCampaignMember} from '@/services/campaign-permissions';
export default gameApi(['GET'],async(req,res,userId)=>{
 const id=idInput.parse(req.query.id);
 await requireCampaignMember(userId,id);
 res.status(200).json(await db.select().from(history).where(eq(history.campaignId,id)).orderBy(desc(history.createdAt)).limit(50));
});
