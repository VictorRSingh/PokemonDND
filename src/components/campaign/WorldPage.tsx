import type {SheetAsset,SpriteAsset} from '@/lib/bellwater-motion';
import BellwaterPreview from './BellwaterPreview';
import BellwaterLiveSession from './BellwaterLiveSession';
export default function WorldPage({sprites,npcs,campaignId}:{sprites:SpriteAsset[];npcs:Record<number,SheetAsset|null>;campaignId:string|null}){
 return campaignId?<BellwaterLiveSession key={campaignId} id={campaignId} sprites={sprites} npcs={npcs}/>:<BellwaterPreview sprites={sprites} npcs={npcs}/>;
}

