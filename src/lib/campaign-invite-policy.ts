export function campaignInvitationBlock(campaign: {
  status: string;
  startedAt?: string | Date | null;
  settings: { allowLateJoin: boolean };
}) {
  if (campaign.status !== 'active') return 'Invitations are closed while this campaign is inactive.';
  if (campaign.startedAt && !campaign.settings.allowLateJoin) return 'Invitations are closed because late joining is disabled for this campaign.';
}
