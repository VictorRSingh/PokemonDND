export type CampaignStartState = 'pre-game' | 'started' | 'legacy-started' | 'review';

export function campaignInvitationBlock(campaign: {
  status: string;
  startedAt?: string | Date | null;
  settings: { allowLateJoin: boolean };
  startState?: CampaignStartState;
}) {
  if (campaign.status !== 'active') return 'Invitations are closed while this campaign is inactive.';
  if (!campaign.settings.allowLateJoin) {
    if (campaign.startState === 'review') return 'Invitations are closed until the owner resolves the legacy start evidence.';
    if (campaign.startedAt || campaign.startState === 'started' || campaign.startState === 'legacy-started') {
      return 'Invitations are closed because late joining is disabled for this campaign.';
    }
  }
}
