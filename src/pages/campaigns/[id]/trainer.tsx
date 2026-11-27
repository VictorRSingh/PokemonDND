import CampaignCollection from '@/components/campaign/CampaignCollection';
import { requireSession } from '@/lib/require-session';

export const getServerSideProps = requireSession;
export default function CampaignPage() { return <CampaignCollection view="trainer" />; }
