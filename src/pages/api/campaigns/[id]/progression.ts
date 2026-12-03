import { gameApi } from '@/lib/game-api';
import { idInput } from '@/lib/game-validation';
import { progressionCommandInput } from '@/lib/progression-input';
import { decideCampaignImport,selectCampaignStarter } from '@/services/campaign-onboarding';
import { saveProgressionPolicy } from '@/services/progression-policy';
import { getProgressionView } from '@/services/progression-view';
import {resolveAdvancement} from '@/services/campaign-advancement';
import { updateTravellingTeam } from '@/services/travelling-team';

export default gameApi(['GET','POST'],async(req,res,user)=>{
  const campaignId=idInput.parse(req.query.id);
  if (req.method==='GET') {res.status(200).json(await getProgressionView(user,campaignId));return;}
  const command=progressionCommandInput.parse(req.body);
  switch (command.kind) {
    case 'policy': res.status(200).json(await saveProgressionPolicy(user,campaignId,command.expectedRevision,command.settings));return;
    case 'team': res.status(200).json(await updateTravellingTeam(user,campaignId,command.expectedRevision,command.slots));return;
    case 'starter': res.status(201).json(await selectCampaignStarter(user,campaignId,command.speciesId));return;
    case 'approve-import':case 'decline-import':case 'withdraw-import':
      res.status(200).json(await decideCampaignImport(user,campaignId,command.requestId,command.kind));return;
    case 'advancement':res.status(200).json(await resolveAdvancement(user,campaignId,command));return;
  }
});
