// Executes the real Android promo module, real heart-reward model and billing
// module with a deterministic in-memory DOM/clock. No browser, player storage,
// Google API, purchase or paid service is involved.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),staged=process.argv.includes('--staged');
const uiRoot=path.join(root,staged?'generated/base-assets':'web');
const promoPath=path.join(uiRoot,'play-heart-videos.js'),billingPath=path.join(uiRoot,'play-billing.js');
const modelPath=path.join(root,'generated/base-assets/game-6460.js');
const promo=fs.readFileSync(promoPath,'utf8'),billing=fs.readFileSync(billingPath,'utf8'),game=fs.readFileSync(modelPath,'utf8');
const modelStart=game.indexOf('const PATREON_HEART_REWARD_COOLDOWN_MS='),modelEnd=game.indexOf('\n\nfunction render(){',modelStart);
assert(modelStart>=0&&modelEnd>modelStart,'Actual staged heart-reward model is available');
const records=[],elements=new Map(),listeners=new Map(),timers=new Map(),entitlements=[];
let clock=Date.UTC(2026,9,15),nextTimer=0,plays=0,pauses=0,saves=0;
class ClockDate extends Date {constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}}
class FixtureEvent {constructor(type,options={}){this.type=type;Object.assign(this,options);}}
function classList(node){const values=new Set();return{add(...items){items.forEach(x=>values.add(x));},remove(...items){items.forEach(x=>values.delete(x));},contains(x){return values.has(x)||node.className.split(/\s+/).includes(x);},toggle(x,force){const on=force===undefined?!values.has(x):!!force;on?values.add(x):values.delete(x);return on;}};}
function descendants(node){return node.children.flatMap(child=>[child,...descendants(child)]);}
function matches(node,selector){if(selector.startsWith('#'))return node.id===selector.slice(1);if(selector.startsWith('.'))return node.classList.contains(selector.slice(1));const data=selector.match(/^\[data-([\w-]+)(?:="([^"]*)")?\]$/);if(data){const key=data[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase());return key in node.dataset&&(data[2]===undefined||node.dataset[key]===data[2]);}return node.tagName===selector.toLowerCase();}
function element(tag='div'){
 const node={tagName:tag.toLowerCase(),id:'',className:'',children:[],parentElement:null,hidden:false,inert:false,disabled:false,dataset:{},attributes:{},events:new Map(),textContent:'',value:'',paused:true,muted:false,volume:1,currentTime:0,duration:24};
 node.classList=classList(node);node.style={setProperty(){},removeProperty(){}};
 node.focus=()=>{document.activeElement=node;};node.setAttribute=(key,value)=>{node.attributes[key]=String(value);};
 node.addEventListener=(type,fn)=>{const list=node.events.get(type)||[];list.push(fn);node.events.set(type,list);};
 node.closest=selector=>{for(let current=node;current;current=current.parentElement)if(selector.split(',').some(part=>matches(current,part.trim())))return current;return null;};
 node.fire=(type,extra={})=>{const event={type,target:node,preventDefault(){},stopPropagation(){},...extra};for(const fn of node.events.get(type)||[])fn(event);node['on'+type]?.(event);for(const fn of listeners.get(type)||[])fn(event);};
 node.click=()=>{if(!node.disabled)node.fire('click');};
 node.play=()=>{plays++;node.paused=false;return Promise.resolve();};node.pause=()=>{pauses++;node.paused=true;};
 node.appendChild=child=>{child.parentElement=node;node.children.push(child);if(child.id)elements.set(child.id,child);return child;};
 node.after=child=>{assert(node.parentElement);node.parentElement.appendChild(child);};
 node.querySelector=selector=>descendants(node).find(child=>matches(child,selector))||null;
 node.querySelectorAll=selector=>descendants(node).filter(child=>matches(child,selector));
 Object.defineProperty(node,'innerHTML',{get(){return node.html||'';},set(html){
  for(const child of descendants(node))if(child.id&&elements.get(child.id)===child)elements.delete(child.id);
  node.children=[];node.html=html;
  for(const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)){
   const child=element(match[1]),attrs=match[2];child.disabled=/\bdisabled\b/.test(attrs);
   for(const attribute of attrs.matchAll(/([\w-]+)\s*=\s*(["'])(.*?)\2/g)){
    const [,key,,value]=attribute;child.attributes[key]=value;
    if(key==='id')child.id=value;else if(key==='class')child.className=value;else if(key.startsWith('data-'))child.dataset[key.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=value;
   }
   if(child.tagName==='select'){
    const selectBody=html.match(new RegExp('<select\\b[^>]*id="'+child.id+'"[^>]*>([\\s\\S]*?)<\\/select>'))?.[1]||'';
    child.value=selectBody.match(/<option\b[^>]*value="([^"]+)"[^>]*\bselected\b/)?.[1]||selectBody.match(/<option\b[^>]*value="([^"]+)"/)?.[1]||'';
   }
   node.appendChild(child);
  }
 }});
 return node;
}
const body=element('body'),app=element('main'),health=element('section'),message=element('p');
app.className='app';health.id='healthSection';message.id='message';body.appendChild(app);app.appendChild(health);health.appendChild(message);
const document={body,documentElement:element('html'),readyState:'complete',visibilityState:'visible',activeElement:element('button'),createElement:element,getElementById:id=>elements.get(id)||null,querySelector:selector=>matches(body,selector)?body:body.querySelector(selector),querySelectorAll:selector=>body.querySelectorAll(selector),addEventListener(type,fn){const list=listeners.get(type)||[];list.push(fn);listeners.set(type,list);}};
const window={LANGUAGE_MINER_PREVIEW:false,LanguageMinerPlayReview:{active:()=>false},LanguageMinerPlay:{save(){}},japaneseMinerActiveProfile:()=>context.activeProfileId?{id:context.activeProfileId}:null,setJapaneseMinerVerifiedSupporterEntitlement(value){entitlements.push(value);},addEventListener(type,fn){document.addEventListener(type,fn);},dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event);}};
const context=vm.createContext({window,document,Date:ClockDate,Math,CustomEvent:FixtureEvent,Event:FixtureEvent,performance:{now:()=>clock},state:{hearts:2,maxHearts:5,developerInfiniteHearts:false,patreonHeartVideoReward:{lastClaimedAt:0,lastTier:0,claims:0}},activeProfileId:'disposable-test',save(){saves++;},render(){},setMessage(){},requestAnimationFrame(fn){fn();return 1;},setInterval(fn,ms){const id=++nextTimer;timers.set(id,{fn,ms});return id;},clearInterval(id){timers.delete(id);}});
vm.runInContext(game.slice(modelStart,modelEnd),context,{filename:modelPath});
vm.runInContext(billing,context,{filename:billingPath});
vm.runInContext(promo,context,{filename:promoPath});
const reward=window.LanguageMinerPatreonHeartReward,promoApi=window.LanguageMinerPatreonHeartVideos,billingApi=window.LanguageMinerPlayBilling;
let initialEligibleEntry;
function check(name,fn){fn();records.push({name,passed:true});}
function overlay(){return document.getElementById('patreonHeartVideoOverlay');}
function content(){return document.getElementById('patreonHeartVideoContent');}
function start(){content().querySelector('[data-patreon-video-tier]').click();return document.getElementById('patreonTierVideo');}
check('No floating promotion is created',()=>assert.equal(document.getElementById('patreonHeartRewardLauncher'),null));
check('One inline promotion; opening is opt-in',()=>{assert.equal(document.querySelectorAll('#patreonHeartRewardCard').length,1);assert.equal(plays,0);assert.equal(overlay(),null);});
check('Repeated refresh during pointerdown preserves the clicked entry',()=>{const card=document.getElementById('patreonHeartRewardCard');initialEligibleEntry=card.querySelector('#openPatreonHeartVideos');document.addEventListener('pointerdown',()=>promoApi.refresh());initialEligibleEntry.fire('pointerdown');promoApi.refresh();assert.equal(card.querySelector('#openPatreonHeartVideos'),initialEligibleEntry,'Eligible refresh must not replace a pressed button');initialEligibleEntry.click();assert(overlay());assert.equal(overlay().hidden,false);document.getElementById('patreonHeartVideoClose').click();assert.equal(card.querySelector('#openPatreonHeartVideos'),initialEligibleEntry,'Close restores the same eligible entry');});
check('Recreated entry/selector/close controls retain delegated actions',()=>{const card=document.getElementById('patreonHeartRewardCard');card.innerHTML=card.innerHTML;const recreatedEntry=card.querySelector('#openPatreonHeartVideos');assert.equal(recreatedEntry.events.size,0,'Recreation removes element listeners');recreatedEntry.click();assert(overlay(),'Actual delegated entry opens after recreation');content().innerHTML=content().innerHTML;const select=content().querySelector('#patreonSelectedTier');select.value='2';select.fire('change');assert.equal(content().querySelector('[data-patreon-video-tier]').dataset.patreonVideoTier,'2');const oldClose=document.getElementById('patreonHeartVideoClose'),parent=oldClose.parentElement,recreatedClose=element('button');recreatedClose.id=oldClose.id;recreatedClose.parentElement=parent;parent.children[parent.children.indexOf(oldClose)]=recreatedClose;elements.set(recreatedClose.id,recreatedClose);recreatedClose.click();assert.equal(overlay().hidden,true);assert.equal(card.hidden,false);assert.equal(context.state.hearts,2);assert.equal(saves,0);assert.equal(plays,0);});
check('Eligible user can open one selected preview',()=>{promoApi.open();assert.equal(overlay().hidden,false);assert.equal(document.getElementById('patreonHeartRewardCard').hidden,true);assert.equal(content().querySelectorAll('img').length,1);assert.equal(content().querySelectorAll('[data-patreon-video-tier]').length,1);assert.equal((content().innerHTML.match(/<option /g)||[]).length,3);assert.equal(plays,0);});
check('Promotion/purchase status clearly labeled',()=>{assert.match(overlay().innerHTML,/OPTIONAL MEMBERSHIP PROMOTION/);assert.match(content().innerHTML,/purchases are disabled/i);assert.match(content().innerHTML,/no payment is available or required/i);});
check('User changes selected preview without starting playback',()=>{const select=content().querySelector('#patreonSelectedTier');select.value='2';select.fire('change');assert.equal(content().querySelectorAll('img').length,1);assert.equal(content().querySelector('[data-patreon-video-tier]').dataset.patreonVideoTier,'2');assert.equal(plays,0);});
check('Invalid selector value cannot start another offer',()=>{const select=content().querySelector('#patreonSelectedTier');select.value='99';select.fire('change');assert.equal(content().querySelector('[data-patreon-video-tier]').dataset.patreonVideoTier,'2');});
check('User starts only selected video; Stop is immediate',()=>{const video=start();assert.equal(plays,1);assert.equal(content().querySelectorAll('video').length,1);assert.equal(content().querySelectorAll('img').length,0);assert.equal(video.paused,false);assert(document.getElementById('patreonVideoCancel'));assert(document.getElementById('patreonHeartVideoClose'));document.getElementById('patreonVideoCancel').click();assert.equal(overlay().hidden,true);assert.equal(context.state.hearts,2);assert.equal(saves,0);assert.equal(reward.claim('invalid').ok,false);});
check('Closing cancels immediately without awarding a heart',()=>{promoApi.open();const video=start();document.getElementById('patreonHeartVideoClose').click();video.fire('ended');assert.equal(overlay().hidden,true);assert.equal(document.getElementById('patreonHeartRewardCard').hidden,false);assert.equal(context.state.hearts,2);assert.equal(saves,0);});
check('Canceled playback cannot award after elapsed time',()=>{clock+=24000;assert.equal(reward.claim('canceled-session').ok,false);assert.equal(context.state.hearts,2);});
check('Full hearts suppress promotion and prevent opening',()=>{context.state.hearts=5;promoApi.refresh();assert.equal(document.getElementById('patreonHeartRewardCard').hidden,true);promoApi.open();assert.equal(overlay().hidden,true);});
check('Infinite hearts suppress promotion',()=>{context.state.hearts=2;context.state.developerInfiniteHearts=true;promoApi.refresh();assert.equal(document.getElementById('patreonHeartRewardCard').hidden,true);assert.equal(reward.status().eligible,false);context.state.developerInfiniteHearts=false;});
check('No active player suppresses promotion and eligibility',()=>{context.activeProfileId='';promoApi.refresh();assert.equal(document.getElementById('patreonHeartRewardCard').hidden,true);assert.equal(reward.status().eligible,false);context.activeProfileId='disposable-test';});
check('Rejected tier cannot begin actual reward model',()=>assert.equal(reward.begin(4).ok,false));
check('Premature claim is rejected by actual duration model',()=>{const session=reward.begin(1);assert.equal(session.durationMs,24000);assert.equal(reward.claim(session.sessionId).ok,false);reward.cancel(session.sessionId);assert.equal(context.state.hearts,2);});
check('Completed selected video grants exactly one heart',()=>{promoApi.refresh();promoApi.open();const select=content().querySelector('#patreonSelectedTier');select.value='3';select.fire('change');const video=start();clock+=24000;video.currentTime=24;video.fire('ended');assert.equal(context.state.hearts,3);assert.equal(context.state.patreonHeartVideoReward.lastTier,3);assert.equal(context.state.patreonHeartVideoReward.claims,1);assert.equal(saves,1);});
check('Completion leaves real billing tier zero',()=>{billingApi.receive({tier:3,expiresAt:clock+60000,configured:false,message:'Disabled',products:[]});assert.equal(billingApi.tier(),0);assert.equal(entitlements.at(-1).tier,0);});
check('Six-hour cooldown prevents another video',()=>{assert.equal(reward.status().eligible,false);assert.equal(reward.status().remainingMs,21600000);assert.equal(reward.begin(2).ok,false);promoApi.refresh();assert.equal(document.getElementById('patreonHeartRewardCard').hidden,true);document.getElementById('patreonVideoResultClose').click();assert.equal(document.getElementById('patreonHeartRewardCard').hidden,false);assert.match(document.getElementById('patreonHeartRewardCard').innerHTML,/Cooldown active/);promoApi.open();assert.equal(overlay().hidden,true);});
check('Cooldown expires without granting extra hearts',()=>{const card=document.getElementById('patreonHeartRewardCard'),cooldownButton=card.querySelector('button');assert.equal(cooldownButton.disabled,true);clock+=21600000;promoApi.refresh();assert.equal(reward.status().eligible,true);assert.equal(context.state.hearts,3);assert.equal(saves,1);assert.notEqual(card.querySelector('#openPatreonHeartVideos'),cooldownButton,'Eligibility change replaces the disabled cooldown control');assert.notEqual(card.querySelector('#openPatreonHeartVideos'),initialEligibleEntry);assert.equal(card.querySelector('#openPatreonHeartVideos').disabled,false);});
check('No duplicate placement after all state changes',()=>{assert.equal(document.querySelectorAll('#patreonHeartRewardCard').length,1);assert.equal(document.getElementById('patreonHeartRewardLauncher'),null);assert(pauses>0);});
console.log(JSON.stringify({passed:true,cases:records.length,scope:staged?'actual staged modules':'actual source promo/billing and staged reward model',paths:{promo:promoPath,billing:billingPath,model:modelPath},records,noNetwork:true,noRealPlayerStorage:true,noPurchase:true,physicalDeviceTested:false},null,2));
