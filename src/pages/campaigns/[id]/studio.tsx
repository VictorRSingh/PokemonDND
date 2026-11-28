import AdventureScreen from '@/components/campaign/AdventureScreen';
import { requireSession } from '@/lib/require-session';

export const getServerSideProps=requireSession;
export default function StudioPage(){return <AdventureScreen screen="studio"/>;}
