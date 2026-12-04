import {battlePrizeMoney} from '@/engine/core/battle-money';
import {randomInt} from 'node:crypto';
import {and,eq,sql} from 'drizzle-orm';
import {db} from '@/db';
import {campaignCharacters,campaignPokemon} from '@/db/schema/campaigns';
import {ApiError} from '@/lib/game-api';
import type {AdventureTx} from './adventure-store';
import {assertPokemonFree,readTravellingTeam} from './travelling-team';
import {lockedProgressionAccess,readProgressionPolicy} from './progression-policy';
import {requireCampaignMember,type CampaignAccess} from './campaign-permissions';
import {shopItems,shopIds,medicineIds,medicines,medicineHealing,salePrice,type MedicineId,type ShopItem} from '@/engine/core/shop-items';
import {basicBallRules,type BallId} from '@/engine/core/handbook-capture';
import {adventureTrainerProfile} from './adventure-trainers';
import {trainerSkillModifier} from '@/engine/core/trainer-skill';
import {getProficiencyBonus} from '@/engine/core/progression';
import {speciesData} from './campaign-onboarding';
import {captureConditions} from '@/engine/core/capture-status';
import type {V2Encounter,V2Pokemon} from '@/engine/core/v2/types';
import {encounterSpecies,type AdventureEncounterTemplate} from '@/engine/core/adventure-encounter';

type Stock=Record<BallId,number>;
const empty:Stock={pokeball:0,greatball:0,ultraball:0,hyperball:0};
async function schemaReady(tx:AdventureTx){
 const {rows:[row]}=await tx.execute<{ready:boolean}>(sql`select to_regclass('public.campaign_capture_bags') is not null as ready`);
 return !!row?.ready;
}
export async function shopSchemaReady(tx:AdventureTx){const {rows:[row]}=await tx.execute<{ready:boolean}>(sql`select count(*)=2 as ready from information_schema.columns where table_schema='public' and table_name='campaign_capture_bags' and column_name in ('money','potion')`);return !!row?.ready;}
export async function economyReady(tx:AdventureTx){const {rows:[row]}=await tx.execute<{ready:boolean}>(sql`select to_regclass('public.campaign_battle_money') is not null and (select count(*)=2 from information_schema.columns where table_schema='public' and table_name='campaign_capture_bags' and column_name in ('superpotion','hyperpotion')) as ready`);return !!row?.ready;}
async function ownTrainer(tx:AdventureTx,access:CampaignAccess){
 if(!access.membership.isPlayer)throw new ApiError(403,'Player membership required.');
 const [trainer]=await tx.select().from(campaignCharacters).where(eq(campaignCharacters.memberId,access.membership.id));
 if(!trainer)throw new ApiError(409,'Create your campaign trainer first.');
 return trainer;
}
async function readStock(tx:AdventureTx,id:string){
 const {rows:[stock]}=await tx.execute<Stock>(sql`select pokeball,greatball,ultraball,hyperball from campaign_capture_bags where trainer_id=${id}`);
 return stock;
}
export async function getCaptureBag(user:string,campaignId:string){
 return db.transaction(async tx=>{
  const access=await requireCampaignMember(user,campaignId,tx);
  const supported=access.membership.isPlayer&&access.campaign.playMode==='solo'&&access.campaign.dmMode==='automated';
  const ready=await schemaReady(tx);
  const [trainer]=supported?await tx.select().from(campaignCharacters).where(eq(campaignCharacters.memberId,access.membership.id)):[];
  const stock=ready&&trainer?await readStock(tx,trainer.id):undefined;
  const shopReady=ready&&await shopSchemaReady(tx);
  const economy=shopReady&&stock&&trainer?(await tx.execute<{money:number;potion:number}>(sql`select money,potion from campaign_capture_bags where trainer_id=${trainer.id}`)).rows[0]:undefined;
  const expanded=shopReady&&await economyReady(tx);
  const extra=expanded&&stock&&trainer?(await tx.execute<{superpotion:number;hyperpotion:number}>(sql`select superpotion,hyperpotion from campaign_capture_bags where trainer_id=${trainer.id}`)).rows[0]:undefined;
  return {expanded,superpotion:extra?.superpotion??0,hyperpotion:extra?.hyperpotion??0,shopReady,money:economy?.money??0,potion:economy?.potion??0,schemaReady:ready,supported,hasTrainer:!!trainer,claimed:!!stock,stock:stock??empty,active:access.campaign.status==='active'};
 });
}
export async function claimCaptureKit(user:string,campaignId:string){
 return db.transaction(async tx=>{
  const access=await lockedProgressionAccess(tx,campaignId,user);
  if(access.campaign.playMode!=='solo'||access.campaign.dmMode!=='automated')throw new ApiError(409,'Capture trial is available in automated solo campaigns.');
  if(!await schemaReady(tx))throw new ApiError(409,'Capture inventory migration required.');
  const trainer=await ownTrainer(tx,access);
  await tx.execute(sql`insert into campaign_capture_bags(trainer_id,pokeball) values (${trainer.id},5) on conflict (trainer_id) do nothing`);
  return {stock:await readStock(tx,trainer.id),claimed:true};
 });
}
export async function captureContext(tx:AdventureTx,access:CampaignAccess,state:V2Encounter,actorId:string,targetId:string,ball:BallId){
 if(access.campaign.playMode!=='solo'||access.campaign.dmMode!=='automated'||state.kind!=='wild'||!await schemaReady(tx))throw new ApiError(409,'Capture is unavailable in this encounter.');
 const trainer=await ownTrainer(tx,access);
 if(!state.teams.some(t=>t.id===trainer.id&&t.memberId===access.membership.id)||!state.combatants.some(a=>a.id===actorId&&a.teamId===trainer.id))throw new ApiError(403,'Own acting Pokemon required.');
 const {rows:[origin]}=await tx.execute<{discovery:{trigger:string;template:AdventureEncounterTemplate;seed:number}}>(sql`
 select ev.detail->'discovery' as discovery from adventure_encounter_links link
 join campaign_progress p on p.campaign_id=link.campaign_id and p.visit_id=link.visit_id
 join adventure_events ev on ev.campaign_id=link.campaign_id and ev.detail->'discovery'->>'id'=link.id::text
 where link.campaign_id=${state.campaignId} and link.encounter_id=${state.id} and link.status='linked'
 order by ev.revision desc limit 1`);
 const target=state.combatants.find(a=>a.id===targetId);
 const index=Number(/^generated-1-(\d+)$/.exec(targetId)?.[1]??-1);
 if(!origin||!['wild','random'].includes(origin.discovery.trigger)||!target||encounterSpecies(origin.discovery.template,origin.discovery.seed)[index]!==target.pokemon.speciesId)throw new ApiError(409,'Only original wild encounter Pokemon can be caught.');
 const stock=await readStock(tx,trainer.id);
 if(!stock||stock[ball]<1)throw new ApiError(409,'No selected Poke Balls remain. Open your campaign bag.');
 const profile=adventureTrainerProfile(trainer.skillProfile);
 const modifier=trainerSkillModifier(profile,'Animal Handling').abilityModifier+getProficiencyBonus(profile.level)+basicBallRules[ball].modifier;
 return {trainerId:trainer.id,trainerLevel:profile.level,modifier};
}
export async function commitCapture(tx:AdventureTx,trainerId:string,ball:BallId,target:V2Pokemon,success:boolean,actors:readonly V2Pokemon[]){
 // BallId was validated at HTTP boundary. SQL identifier must remain an allowlisted constant.
 const column=sql.identifier(ball);
 const result=await tx.execute(sql`update campaign_capture_bags set ${column}=${column}-1 where trainer_id=${trainerId} and ${column}>0 returning trainer_id`);
 if(!result.rows.length)throw new ApiError(409,'No selected Poke Balls remain.');
 if(!success)return null;
 const row=speciesData(target.pokemon.speciesId);
 // Preserve actual level, HP, abilities, and known moves; never copy enemy runtime identity.
 const data={...row.data,current_level:target.level,hit_points:target.maximumHP,current_hit_points:target.currentHP,armor_class:target.armorClass,
 stats:Object.fromEntries(Object.entries(target.abilityScores).map(([k,value])=>[k,{value}])),
 selected_moves:target.pokemon.learnedMoves.map(m=>m.moveId),selected_ability:target.pokemon.abilityId??undefined,captured_conditions:captureConditions(target,actors)};
 const [caught]=await tx.insert(campaignPokemon).values({...row,characterId:trainerId,data}).returning({id:campaignPokemon.id});
 return caught.id;
}

export async function buyShopItem(tx:AdventureTx,access:CampaignAccess,regionId:string,location:string,item:ShopItem,quantity:number,sell=false){
 if(access.campaign.playMode!=='solo'||access.campaign.dmMode!=='automated'||location!=='landing')throw new ApiError(409,'Visit the Reed Landing market.');
 const {rows:[region]}=await tx.execute<{source:string}>(sql`select source from adventure_regions where id=${regionId} and campaign_id=${access.campaign.id}`);
 if(region?.source!=='bellwater'||!await shopSchemaReady(tx))throw new ApiError(409,'Market is unavailable.');
 if(!shopIds.includes(item)||!Number.isInteger(quantity)||quantity<1||quantity>20)throw new ApiError(400,'Invalid purchase.');
 if((sell||item==='superpotion'||item==='hyperpotion')&&!await economyReady(tx))throw new ApiError(409,'Economy expansion migration required.');
 const trainer=await ownTrainer(tx,access),cost=(sell?salePrice(item):shopItems[item].price)*quantity,column=sql.identifier(item);
 const ongoing=await tx.execute(sql`select 1 from campaign_encounters where campaign_id=${access.campaign.id} and status in ('active','paused','setup') limit 1`);
 if(ongoing.rows.length)throw new ApiError(409,'Finish the current encounter before shopping.');
 const {rows:[receipt]}=sell?await tx.execute<{money:number}>(sql`update campaign_capture_bags set money=money+${cost},${column}=${column}-${quantity} where trainer_id=${trainer.id} and money<=100000000-${cost} and ${column}>=${quantity} returning money`):await tx.execute<{money:number}>(sql`update campaign_capture_bags set money=money-${cost},${column}=${column}+${quantity} where trainer_id=${trainer.id} and money>=${cost} and ${column}<=9999-${quantity} returning money`);
 if(!receipt)throw new ApiError(409,sell?'Not enough items or wallet space.':'Claim your starter kit, check your balance and available bag space.');
 return {kind:sell?'shop-sale':'shop-purchase',detail:{message:(sell?'Sold ':'Purchased ')+quantity+' '+item+' for '+cost+' Pokedollars.',item,quantity,cost},result:{item,quantity,cost,money:receipt.money}};
}
export async function potionContext(tx:AdventureTx,access:CampaignAccess,state:V2Encounter,actorId:string,item:MedicineId='potion'){
 if(access.campaign.playMode!=='solo'||access.campaign.dmMode!=='automated'||!await shopSchemaReady(tx))throw new ApiError(409,'Healing items unavailable.');
 const trainer=await ownTrainer(tx,access);
 if(!state.teams.some(t=>t.id===trainer.id&&t.memberId===access.membership.id)||!state.combatants.some(a=>a.id===actorId&&a.teamId===trainer.id))throw new ApiError(403,'Own acting Pokemon required.');
 if(!medicineIds.includes(item)||(item!=='potion'&&!await economyReady(tx)))throw new ApiError(409,'Medicine unavailable.');
 const column=sql.identifier(item);
 const {rows:[stock]}=await tx.execute<{quantity:number}>(sql`select ${column} as quantity from campaign_capture_bags where trainer_id=${trainer.id}`);
 if(!stock||stock.quantity<1)throw new ApiError(409,'No selected medicine remains.');
 return {trainerId:trainer.id};
}
export async function commitPotion(tx:AdventureTx,trainerId:string,item:MedicineId='potion'){
 if(!medicineIds.includes(item))throw new ApiError(400,'Invalid medicine.');
 const column=sql.identifier(item);
 const {rows}=await tx.execute(sql`update campaign_capture_bags set ${column}=${column}-1 where trainer_id=${trainerId} and ${column}>0 returning trainer_id`);
 if(!rows.length)throw new ApiError(409,'No Potions remain.');
}

export async function useWorldMedicine(tx:AdventureTx,access:CampaignAccess,item:MedicineId,pokemonId:string){
 const campaign=access.campaign;
 if(campaign.playMode!=='solo'||campaign.dmMode!=='automated'||!await economyReady(tx)||!campaign.settings.progressionRevision)throw new ApiError(409,'Enable progression and the expanded economy first.');
 const policy=await readProgressionPolicy(tx,campaign.id,campaign.settings.progressionRevision);
 if(!policy.settings.persistentResources.hp||policy.settings.permanentDeath!=='disabled')throw new ApiError(409,'Persistent HP and standard recovery required.');
 const trainer=await ownTrainer(tx,access),team=await readTravellingTeam(tx,campaign.id,trainer.id);
 if(!team.slots.includes(pokemonId))throw new ApiError(409,'Choose a travelling Pokemon.');
 await assertPokemonFree(tx,campaign.id,[pokemonId]);
 const ongoing=await tx.execute(sql`select 1 from campaign_encounters where campaign_id=${campaign.id} and status in ('active','paused','setup') limit 1`);
 if(ongoing.rows.length)throw new ApiError(409,'Finish the current battle first.');
 const [row]=await tx.select().from(campaignPokemon).where(and(eq(campaignPokemon.id,pokemonId),eq(campaignPokemon.characterId,trainer.id))).for('update');
 if(!row)throw new ApiError(404,'Pokemon not found.');
 const max=row.data.hit_points,hp=row.data.current_hit_points??max;
 if(hp<=0||hp>=max)throw new ApiError(409,'Select an injured conscious Pokemon.');
 const rule=medicines[item],faces=Array.from({length:rule.healingDice},()=>randomInt(1,rule.healingSides+1));
 const healed=medicineHealing(item,hp,max,faces);
 await commitPotion(tx,trainer.id,item);
 await tx.update(campaignPokemon).set({data:{...row.data,current_hit_points:hp+healed},updatedAt:new Date()}).where(eq(campaignPokemon.id,pokemonId));
 await tx.execute(sql`update campaign_pokemon_progression set revision=revision+1 where campaign_id=${campaign.id} and pokemon_id=${pokemonId}`);
 return {kind:'medicine-used',detail:{message:row.name+' recovered '+healed+' HP.',item,pokemonId,healed,faces},result:{item,pokemonId,healed,hp:hp+healed,faces}};
}
export async function finishBattleMoney(tx:AdventureTx,access:CampaignAccess,state:V2Encounter){
 if(access.campaign.playMode!=='solo'||access.campaign.dmMode!=='automated'||!access.membership.isPlayer||state.status!=='completed'||state.result?.kind!=='victory'||state.result.winner!=='side-0'||!await economyReady(tx))return 0;
 const {rows:[linked]}=await tx.execute<{id:string}>(sql`select encounter_id as id from adventure_encounter_links where campaign_id=${state.campaignId} and encounter_id=${state.id} and status='linked'`);
 if(!linked)return 0;
 const trainer=await ownTrainer(tx,access);
 if(!state.teams.some(t=>t.id===trainer.id&&t.memberId===access.membership.id))return 0;
 const amount=battlePrizeMoney({...state,rules:{...state.rules,activePokemonLimit:6}},'side-0',state.combatants.filter(a=>a.sideId==='side-1'&&a.currentHP===0).reduce((n,a)=>n+100*a.level,0));
 if(!amount)return 0;
 const {rows:[bag]}=await tx.execute<{money:number}>(sql`select money from campaign_capture_bags where trainer_id=${trainer.id} for update`);
 if(!bag)return 0;
 const credit=Math.min(amount,100000000-bag.money);if(!credit)return 0;
 const {rows}=await tx.execute(sql`insert into campaign_battle_money(encounter_id,trainer_id,amount) values (${state.id},${trainer.id},${credit}) on conflict do nothing returning encounter_id`);
 if(!rows.length)return 0;
 await tx.execute(sql`update campaign_capture_bags set money=money+${credit} where trainer_id=${trainer.id}`);
 return credit;
}
