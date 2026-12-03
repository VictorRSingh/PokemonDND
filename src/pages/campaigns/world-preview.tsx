import type {GetServerSideProps} from 'next';
import {isEncounterId} from '@/lib/campaign-adventure';
import WorldPage from '@/components/campaign/WorldPage';
export default WorldPage;
export const getServerSideProps:GetServerSideProps=async ctx=>{
 const legacy=ctx.query.campaign;
 if(typeof legacy==='string'&&isEncounterId(legacy))return {redirect:{destination:'/campaigns/'+encodeURIComponent(legacy)+'/world',permanent:false}};
 const {loadWorldPage}=await import('@/services/world-page');
 return loadWorldPage(ctx);
};
