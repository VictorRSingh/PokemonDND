import type {GetServerSideProps} from 'next';
import WorldPage from '@/components/campaign/WorldPage';
export default WorldPage;
export const getServerSideProps:GetServerSideProps=async ctx=>{
 const {loadWorldPage}=await import('@/services/world-page');
 return loadWorldPage(ctx);
};
