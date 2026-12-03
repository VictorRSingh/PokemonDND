import {createCampaignEncounter} from '@/engine/core/campaign-rules';
import type { GetServerSideProps } from 'next';
import { isEncounterId, savedBattleHref } from '@/lib/campaign-adventure';
import {listBattleRoster} from '@/services/campaign-characters';
import { requireSession } from '@/lib/require-session';
import { requireCampaignMember,campaignPermissions } from '@/services/campaign-permissions';
import { randomUUID,randomInt } from 'crypto';
import BattlePage from "@/components/campaign/BattleArena";
export default BattlePage;
export const getServerSideProps: GetServerSideProps = async ctx => {
 const auth = await requireSession(ctx);
 if (!('props' in auth)) return auth;
 const props = await auth.props;
 const campaignId = ctx.params?.id;
 if (typeof campaignId !== 'string') return { notFound: true };
 const base = '/campaigns/' + encodeURIComponent(campaignId);
 const requested = ctx.query.encounter;
 if (requested === 'new') return { redirect: { destination: base + '/encounters', permanent: false } };
 const unavailable = () => ({ props: { ...props, unavailableCampaignId: campaignId } });
 try {
  const access = await requireCampaignMember(props.session.user.id, campaignId);
  const permissions = campaignPermissions(access);
  const manager = permissions.owner || permissions.dm;
  if (!manager && !permissions.player) return unavailable();
  const campaignActive = access.campaign.status === 'active';
  if (requested === undefined) return { props: { ...props, entry: 'recovery', campaignId, campaignActive, memberId: access.membership.id } };
  if (requested !== 'sandbox' && !isEncounterId(requested)) return unavailable();
  const shared = {
   campaignId, campaignActive, memberId: access.membership.id, manager, player: permissions.player,
   multiplayer: access.campaign.playMode === 'multiplayer', campaignName: access.campaign.name,
   dmMode: access.campaign.dmMode, campaignDifficulty: access.campaign.settings.difficulty,
  };
  if (requested === 'sandbox') {
   if (!campaignActive) return unavailable();
   const roster = await listBattleRoster(props.session.user.id, campaignId);
   const initial = createCampaignEncounter(access.campaign, randomUUID(), 'wild', randomInt(1, 2147483647));
   return { props: { ...props, ...shared, entry: 'sandbox', roster, initial } };
  }
  const roster = campaignActive ? await listBattleRoster(props.session.user.id, campaignId,undefined,requested) : [];
  return { props: { ...props, ...shared, entry: 'saved', roster, encounterTarget: requested.toLowerCase(), initialGmDrawer: ctx.query.gm === '1' && manager } };
 } catch {
  return unavailable();
 }
};
