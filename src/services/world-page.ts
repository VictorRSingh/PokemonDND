import type { GetServerSideProps } from 'next';
import { requireSession } from '@/lib/require-session';
import type { SheetAsset,SpriteAsset } from '@/lib/bellwater-motion';
import {isEncounterId} from '@/lib/campaign-adventure';
export const loadWorldPage:GetServerSideProps=async ctx=>{
  const campaignId=typeof ctx.params?.id==='string'?ctx.params.id:null;
  const preview=process.env.NODE_ENV==='development'&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(ctx.req.socket.remoteAddress??'');
  if(!campaignId&&!preview)return {notFound:true};
  if(campaignId&&!isEncounterId(campaignId))return {notFound:true};
  const auth=await requireSession(ctx);
  if(!('props' in auth))return auth;
  const props=await auth.props;
  if(campaignId){
    const {getAdventure}=await import('@/services/adventure-read');
    const {getCampaignCharacter}=await import('@/services/campaign-characters');
    const {supportsLiveWorld}=await import('@/lib/bellwater-live');
    const {eligibleWorldPokemon}=await import('@/lib/world-roster');
    const {ApiError}=await import('@/lib/game-api');
    try{const view=await getAdventure(campaignId,props.session.user.id);
      const base='/campaigns/'+encodeURIComponent(campaignId);
      if(view.campaign.playMode==='multiplayer'&&view.campaign.status==='active'&&view.next.capabilities.player
        &&view.world?.mapProfile==='bellwater-v1'&&['scene','exploration'].includes(view.next.state)){
        const roster=await getCampaignCharacter(props.session.user.id,campaignId);
        if(!eligibleWorldPokemon(roster).length)return {redirect:{destination:base+'/pokemon',permanent:false}};
      }
      if(view.world?.status==='completed'||view.world?.status==='ended'||['completed','closed'].includes(view.next.state))return {redirect:{destination:base+(view.campaign.storyVersion&&view.campaign.status==='active'&&view.world?.status==='completed'?'/story':'/history'),permanent:false}};
      if(!supportsLiveWorld(view))return {redirect:{destination:base+'/adventure',permanent:false}};
    }catch(e){if(e instanceof ApiError&&[403,404].includes(e.status))return {notFound:true};throw e;}
  }
  const {readFile}=await import('node:fs/promises');
  const {resolve}=await import('node:path');
  const root=resolve(process.cwd(),'..','PokemonDND-2D-Resources','spritecollab-sample','sprite');
  // These dimensions and duration ticks match the revision-pinned AnimData.xml.
  const specs=[
    {id:'0133',walk:[40,48,[4,4,4,4,6,2,2]],idle:[24,32,[16,16]]},
    {id:'0007',walk:[32,32,[12,8,12,8]],idle:[32,32,[30,2,2,4,4,4,2,2]]},
    {id:'0001',walk:[40,40,[4,4,4,4,4,4]],idle:[32,40,[40,6,6]]},
    {id:'0004',walk:[32,32,[6,8,6,8]],idle:[32,40,[12,8,8,8]]}
  ] as const;
  const load=async(id:string,name:string,spec:readonly [number,number,readonly number[]]):Promise<SheetAsset|null>=>{
    if(!preview)return null;
    try{return {src:'data:image/png;base64,'+(await readFile(resolve(root,id,name+'-Anim.png'))).toString('base64'),width:spec[0],height:spec[1],durations:[...spec[2]]};}
    catch{return null;}
  };
  const sprites:SpriteAsset[]=await Promise.all(specs.map(async s=>({walk:await load(s.id,'Walk',s.walk),idle:await load(s.id,'Idle',s.idle)})));
  const npcs={54:await load('0054','Idle',[24,40,[16,20,16,20]]),113:await load('0113','Idle',[24,40,[40,2,3,4,3,2]]),352:await load('0352','Idle',[32,48,[40,2,6,2]]),1:sprites[2].idle};
  return {props:{...props,sprites,npcs,campaignId}};
};

