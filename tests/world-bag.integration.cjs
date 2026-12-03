const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{setTimeout:sleep}=require('node:timers/promises');
const {main}=require('./invitation-dev-login.integration.cjs');
main(async({host,database})=>{
 const {campaignPokemon}=require('../src/db/schema/campaigns.ts');
 const expect=async(p,status)=>{const r=await p;assert.equal(r.status,status,JSON.stringify(r.data));return r.data};
 const post=(url,body)=>host.request(url,'POST',body);
 const {campaign}=await expect(post('/api/campaigns',{name:'Bag modal fixture',playMode:'solo',dmMode:'automated',ownerIsPlayer:true,settings:{}}),201);
 const base='/api/campaigns/'+campaign.id,route='/campaigns/'+campaign.id+'/fixture-world';
 const {character}=await expect(post(base+'/character',{mode:'new',name:'Fixture trainer'}),201);
 await database.insert(campaignPokemon).values({characterId:character.id,name:'Charmander',number:4,data:{level:5,armor_class:13,hit_points:30,current_hit_points:30,selected_moves:['Scratch','Ember'],stats:Object.fromEntries(['str','dex','con','int','wis','cha'].map(k=>[k,{value:15}]))}});
 const def=await expect(post(base+'/adventure/definitions',{commandId:randomUUID(),expectedRevision:0,template:'bellwater-world'}),201);
 await expect(post(base+'/lifecycle',{commandId:randomUUID(),expectedRevision:def.revision,command:{kind:'begin',definitionId:def.definitionId}}),200);
 await host.navigate(route);await host.waitFor("!!document.querySelector('canvas[aria-label^=\\\"Pixel-art map\\\"]')");
 await host.viewport(390,844);await sleep(150);
 const position=()=>host.evaluate("Array.from(document.querySelectorAll('div')).find(e=>/^Reed Landing \\/ \\d+, \\d+$/.test(e.textContent))?.textContent");
 const before=await position();assert(before);
 const joy=await host.evaluate("(()=>{const r=document.querySelector('[aria-label=\\\"Movement joystick\\\"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2-25}})()");
 await host.mouse('mousePressed',joy.x,joy.y);await sleep(450);await host.mouse('mouseReleased',joy.x,joy.y);await sleep(260);
 const moved=await position();assert.notEqual(moved,before);
 await host.evaluate("void(window.fixtureCanvas=document.querySelector('canvas[aria-label^=\\\"Pixel-art map\\\"]'))");
 const same=async()=>{assert.equal(await host.evaluate('location.pathname'),route);assert.equal(await position(),moved);assert(await host.evaluate("window.fixtureCanvas===document.querySelector('canvas[aria-label^=\\\"Pixel-art map\\\"]')"))};
 const click=async(selector)=>{const point=await host.evaluate("(()=>{const b=document.querySelector("+JSON.stringify(selector)+");const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:b.contains(document.elementFromPoint(x,y)),disabled:b.disabled}})()");assert(point.hit&&!point.disabled,JSON.stringify({selector,...point}));await host.mouse('mousePressed',point.x,point.y);await host.mouse('mouseReleased',point.x,point.y)};
 const open=async()=>{await host.evaluate("Array.from(document.querySelectorAll('summary')).find(b=>b.textContent.trim()==='Menu').click()");await host.evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Bag').click()");await host.waitFor("!!document.querySelector('[data-world-bag][open] .capture-stock')");assert(await host.evaluate("document.querySelector('[aria-label=\\\"Movement joystick\\\"]').disabled"));await same()};
 await open();
 await host.evaluate("Array.from(document.querySelectorAll('[data-world-bag] button')).find(b=>b.textContent.includes('Claim 5')).click()");
 await host.waitFor("document.querySelector('[data-world-bag] .capture-stock article b')?.textContent.includes('5')");
 assert.equal((await expect(host.request(base+'/capture-bag'),200)).stock.pokeball,5);
 for(const [w,h] of [[320,757],[390,844],[757,320],[1440,900]]){await host.viewport(w,h);await sleep(100);assert(await host.evaluate("(()=>{const d=document.querySelector('[data-world-bag]'),r=d.getBoundingClientRect(),b=d.querySelector('footer button'),q=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&r.height<=innerHeight*.83+2&&b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))})()"),'Bag layout '+w+'x'+h);console.log('Bag viewport PASS '+w+'x'+h)}
 await click('[data-world-bag] footer button');await host.waitFor("!document.querySelector('[data-world-bag]')");await same();assert(await host.evaluate("!document.querySelector('[aria-label=\\\"Movement joystick\\\"]').disabled"));
 await open();assert(await host.evaluate("document.querySelector('[data-world-bag] .capture-stock article b').textContent.includes('5')"));await click('[aria-label="Close bag"]');await host.waitFor("!document.querySelector('[data-world-bag]')");await same();

 const {walkable}=require('../src/lib/bellwater-preview.ts');
 const pos=async area=>{const raw=await host.evaluate("Array.from(document.querySelectorAll('div')).find(e=>e.textContent.startsWith("+JSON.stringify(area+' / ')+")&&/^[0-9]+, [0-9]+$/.test(e.textContent.slice("+String(area.length+3)+")))?.textContent");return raw?.match(/([0-9]+), ([0-9]+)$/)?.slice(1).map(Number)};
 const walk=async(area,label,target)=>{
  let start=await pos(label);assert(start,'No area coordinate '+label);
  const queue=[{p:start,keys:[]}],seen=new Set();let path;
  while(queue.length){const {p,keys}=queue.shift(),k=p.join(',');if(seen.has(k))continue;seen.add(k);if(Math.abs(p[0]-target[0])+Math.abs(p[1]-target[1])===1){path=keys;break;}for(const [dx,dy,key] of [[1,0,'d'],[-1,0,'a'],[0,1,'s'],[0,-1,'w']]){const n=[p[0]+dx,p[1]+dy];if(walkable(area,n[0],n[1]))queue.push({p:n,keys:[...keys,key]});}}
  assert(path,'No route to merchant');for(const key of path){await host.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+"}));window.dispatchEvent(new KeyboardEvent('keyup',{key:"+JSON.stringify(key)+"}))");await sleep(260)}
 };
 await walk('landing','Reed Landing',[21,7]);
 await host.evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Enter market (E)')).click()");
 await host.waitFor("document.body.textContent.includes('Bellwater Market / 13, 14')");
 await walk('market','Bellwater Market',[13,6]);
 await host.evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Talk to Kecleon (E)')).click()");
 await host.waitFor("Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Browse market')");
 const merchantPosition=await pos('Bellwater Market');
 for(const [w,h] of [[320,757],[757,320],[1440,900]]){await host.viewport(w,h);await sleep(100);console.log('Dialogue geometry',JSON.stringify(await host.evaluate("(()=>{const d=document.querySelector('[aria-label=\\\"Pokemon dialogue\\\"]'),m=d.parentElement,b=Array.from(d.querySelectorAll('button')).find(b=>b.textContent==='Browse market'),q=b.getBoundingClientRect();return {dialogue:d.getBoundingClientRect().toJSON(),map:m.getBoundingClientRect().toJSON(),button:q.toJSON(),hit:document.elementFromPoint(q.x+q.width/2,q.y+q.height/2)?.outerHTML.slice(0,180),scroll:d.scrollHeight,client:d.clientHeight,viewport:[innerWidth,innerHeight]}})()")));assert(await host.evaluate("(()=>{const d=document.querySelector('[aria-label=\"Pokemon dialogue\"]'),m=d.parentElement,r=d.getBoundingClientRect(),a=m.getBoundingClientRect(),b=Array.from(d.querySelectorAll('button')).find(b=>b.textContent==='Browse market'),q=b.getBoundingClientRect();return !!m.querySelector('canvas')&&r.left>=a.left&&r.right<=a.right&&r.bottom<=a.bottom&&r.bottom>=a.bottom-12&&b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))&&document.querySelector('[aria-label=\"Movement joystick\"]').disabled&&Array.from(document.querySelectorAll('button')).filter(b=>b.offsetWidth>0&&b.textContent.includes('(E)')).length===1})()"),'Docked dialogue '+w+'x'+h);console.log('Docked dialogue PASS '+w+'x'+h);}
 await host.evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Browse market').click()");
 await host.waitFor("!!document.querySelector('[data-world-bag][open] .shop-list')");
 for(const [w,h] of [[320,757],[757,320],[1440,900]]){await host.viewport(w,h);await sleep(100);assert(await host.evaluate("(()=>{const d=document.querySelector('[data-world-bag]'),r=d.getBoundingClientRect(),q=d.querySelector('footer button').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&d.querySelector('footer button').contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))})()"),'Market layout '+w+'x'+h);}
 await host.evaluate("Array.from(document.querySelectorAll('.shop-list article')).find(e=>e.querySelector('strong').textContent==='Potion').querySelector('button').click()");
 await host.waitFor("document.querySelector('.shop-wallet b')?.textContent.includes('800')");
 const bag=await expect(host.request(base+'/capture-bag'),200);assert.equal(bag.money,800);assert.equal(bag.potion,1);
 await click('[data-shop-mode="sell"]');
 await host.waitFor("document.querySelector('[data-shop-mode=\"sell\"]').getAttribute('aria-pressed')==='true'&&document.querySelector('[data-shop-item=\"potion\"] button').textContent.includes('Sell')");
 assert(await host.evaluate("!document.querySelector('[data-shop-item=\"greatball\"]')"));
 await click('[data-shop-item="potion"] button');
 await host.waitFor("document.querySelector('.shop-wallet b')?.textContent.includes('900')&&!document.querySelector('[data-shop-item=\"potion\"]')");
 const sold=await expect(host.request(base+'/capture-bag'),200);assert.equal(sold.money,900);assert.equal(sold.potion,0);
 await click('[data-shop-mode="buy"]');await host.waitFor("!!document.querySelector('[data-shop-item=\"greatball\"]')");
 console.log('Physical market Sell tab and Potion resale PASS');
 await click('[data-world-bag] footer button');await host.waitFor("!document.querySelector('[data-world-bag]')");assert.deepEqual(await pos('Bellwater Market'),merchantPosition);assert.equal(await host.evaluate('location.pathname'),route);
 console.log('Market modal PASS: real NPC entry, wallet, purchase, responsive layout, return to same tile.');
 console.log('Bag modal PASS: real saved inventory, starter kit, four viewports, pointer return, reopen, same canvas/route/position.');
},'rf3b').catch(e=>{console.error(e);process.exitCode=1});
