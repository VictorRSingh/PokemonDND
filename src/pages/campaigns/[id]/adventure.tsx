import type {GetServerSideProps} from 'next';
import AdventureScreen from '@/components/campaign/AdventureScreen';
import {requireSession} from '@/lib/require-session';
import {isEncounterId} from '@/lib/campaign-adventure';
export const getServerSideProps:GetServerSideProps=async ctx=>{
 const auth=await requireSession(ctx);if(!('props' in auth))return auth;
 const props=await auth.props,id=ctx.params?.id;
 if(typeof id!=='string'||!isEncounterId(id))return {notFound:true};
 const {getAdventure}=await import('@/services/adventure-read');
 const {getCampaign}=await import('@/services/campaigns');
 const {supportsLiveWorld}=await import('@/lib/bellwater-live');
 const {ApiError}=await import('@/lib/game-api');
 const base='/campaigns/'+encodeURIComponent(id);
 try{
  const view=await getAdventure(id,props.session.user.id);
  if(view.world?.status==='completed'||view.world?.status==='ended'||['completed','closed'].includes(view.next.state))return {redirect:{destination:base+(view.campaign.storyVersion&&view.campaign.status==='active'&&view.world?.status==='completed'?'/story':'/history'),permanent:false}};
  if(supportsLiveWorld(view))return {redirect:{destination:base+'/world',permanent:false}};
  if(!view.world&&view.next.state==='draft'&&(await getCampaign(props.session.user.id,id)).campaign.experienceType==='adventure')return {redirect:{destination:base+(view.campaign.playMode==='multiplayer'?'/lobby':'/setup'),permanent:false}};
  return auth;
 }catch(e){if(e instanceof ApiError&&[403,404].includes(e.status))return {notFound:true};throw e;}
};
export default AdventureScreen;
