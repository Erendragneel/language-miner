/* Free review demonstration. Temporary game storage is never a paid entitlement. */
(() => {
 'use strict';
 const profileId='review-demo-20261015',mode='demo';
 let isolated=false,isolationError='',hub,lastFocus;
 const isRequested=()=>new URL(window.location.href).searchParams.get('reviewer')===mode;
 function memoryStorage(){
  const values=new Map();const api={get length(){return values.size;},key(index){return [...values.keys()][Number(index)]??null;},getItem(key){return values.has(String(key))?values.get(String(key)):null;},setItem(key,value){values.set(String(key),String(value));},removeItem(key){values.delete(String(key));},clear(){values.clear();}};
  return new Proxy(api,{get(target,key){if(key in target){const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;}return typeof key==='string'?values.get(key):undefined;},set(target,key,value){if(typeof key!=='string'||key in target)return false;values.set(key,String(value));return true;},deleteProperty(target,key){values.delete(String(key));return true;}});
 }
 if(isRequested()){
  const savedLocal=Object.getOwnPropertyDescriptor(window,'localStorage'),savedSession=Object.getOwnPropertyDescriptor(window,'sessionStorage');
  try{
   Object.defineProperty(window,'localStorage',{value:memoryStorage(),configurable:true});
   Object.defineProperty(window,'sessionStorage',{value:memoryStorage(),configurable:true});
   isolated=true;
  }catch(error){
   try{if(savedLocal)Object.defineProperty(window,'localStorage',savedLocal);else delete window.localStorage;}catch{}
   try{if(savedSession)Object.defineProperty(window,'sessionStorage',savedSession);else delete window.sessionStorage;}catch{}
   isolationError='The temporary demo could not be isolated on this device. Your normal players were not opened. Return to the normal game to continue.';
   window.stop?.();window.location.replace(new URL('play-reviewer-unavailable.html',window.location.href).href);
  }
 }
 const active=()=>isolated;
 function blocked(action='transfer progress'){throw Error('Review demo cannot '+action+'. Exit demo first. Normal players and backups are unchanged.');}
 function start(){
  if(active())return true;
  try{const hasPlayer=!!window.japaneseMinerActiveProfile?.()?.id,saved=window.LanguageMinerPlay?.save?.();if(hasPlayer?saved!==true:saved===false||saved===null)throw Error('Save your current progress with Retry before starting the review demo.');if(window.LanguageMinerCourseCloud?.retryPendingCurrent?.()===false)throw Error('Save your language and course progress with Retry before starting the review demo.');const url=new URL(window.location.href);url.searchParams.set('reviewer',mode);window.location.assign(url.href);return true;}catch(error){window.alert?.(error.message||'The review demo could not be opened.');return false;}
 }
 function exit(){const url=new URL(window.location.href);url.searchParams.delete('reviewer');window.location.replace(url.href);}
 function reset(){if(active())window.location.reload();}
 function seed(){
  if(!active())return null;
  const profile={id:profileId,name:'Review Demo',playEdition:true,reviewerDemo:true};
  const base=typeof DEFAULT_STATE==='undefined'?{}:JSON.parse(JSON.stringify(DEFAULT_STATE));
  Object.assign(base,{level:200,xp:0,hearts:14,maxHearts:14,hints:100,shields:100,gemInventory:{Agate:1000000000000},placementUnlockedThrough:6,selectedStage:0,onboardingComplete:true,placementTestCompleted:true,developerInfiniteHearts:false,voiceEnabled:true,autoSpeak:false,active:null,answered:false});
  base.character={skin:'warm',hairStyle:'short',hairColor:'brown',shirt:'miner',pants:'denim',accessory:'none',accessories:[]};
  base.v5={ownedCompanions:['none','cat'],companion:'cat',ownedCompanionOutfits:['explorer'],companionOutfits:{},buildings:{forge:0,library:0,garden:0,museum:0,home:0},ownedFashion:['jacket:none','gloves:none','shoes:boots'],fashion:{jacket:'none',gloves:'none',shoes:'boots'},ownedHolidaySpecials:[],holidaySpecial:'none'};
  base.v6={tourComplete:true,onboardingGuideOffered:true,explanations:true,supporterTier:0,arcadeOwned:['memory','matching','shooter','echo','grammar','treasure','crystal-memory','impostor']};
  window.localStorage.setItem('jm_profiles',JSON.stringify([profile]));window.localStorage.setItem('jm_active_profile',profile.id);window.localStorage.setItem('jm_profile_'+profile.id,JSON.stringify(base));
  const languages=['en','es','ru','ja','ko','zh','it','fr','de',...Object.keys(window.LANGUAGE_MINER_ADDITIONAL_LANGUAGE_PACKS?.languages||{})],purposes={},placements={},progress={};
  for(const language of languages){purposes[language]='full';placements[language]={status:'tested',reviewerDemo:true};progress[language]={placementUnlockedThrough:6,selectedMine:0,courseMastery:{},mineXpByMine:{},bossDefeatedByMine:{},sectionAnswers:{}};}
  window.localStorage.setItem('lm_multilingual_functional_preview_v1:local:'+profile.id,JSON.stringify({known:'en',learning:'ja',purposes,placements,progress}));
  return profile;
 }
 function close(){if(hub){hub.hidden=true;const app=document.querySelector('.app');if(app)app.inert=false;lastFocus?.focus?.();}}
 function open(){
  if(!active())return start();
  if(!hub){hub=document.createElement('section');hub.id='playReviewerTools';hub.className='play-overlay';hub.setAttribute('role','dialog');hub.setAttribute('aria-modal','true');hub.setAttribute('aria-label','Free review demo');document.body.appendChild(hub);}
  hub.innerHTML='<div class="play-card"><span class="play-eyebrow">FREE REVIEW DEMO · TEMPORARY SAMPLE PLAYER</span><h1 tabindex="-1">Review demo tools</h1><p>Try the real cosmetics, companions, settlement upgrades and all eight study games. Level 200, sample Nuggets and unlocked course access are demonstration data. No learning results or purchases belong to your normal player.</p><p>No login, password, payment or subscription is required. This is complimentary demo access, not a verified Google Play membership. Reloading or Reset demo starts a fresh demonstration. Backups, importing players and device erasure are unavailable here.</p><button data-review-action="character">Character and cosmetic shop</button><button data-review-action="companions">Companions</button><button data-review-action="settlement">Settlement upgrades</button><button data-review-action="arcade">Eight study games</button><button data-review-action="languages">Choose learning languages</button><button data-review-action="close">Continue demonstration</button><button data-review-action="reset">Reset demo</button><button data-review-action="exit">Exit demo</button></div>';
  lastFocus=document.activeElement;hub.hidden=false;const app=document.querySelector('.app');if(app)app.inert=true;
  hub.querySelectorAll('[data-review-action]').forEach(button=>button.onclick=()=>{const action=button.dataset.reviewAction;close();if(action!=='close')for(let i=0;i<12;i++){if(!window.LanguageMinerPlay?.back?.())break;}document.getElementById('closeShopBtn')?.click();if(action==='character'){if(typeof openShop==='function')openShop('character');}else if(action==='companions'||action==='settlement')window.openJapaneseMinerV5?.(action);else if(action==='arcade')window.openJapaneseMinerArcadeShop?.();else if(action==='languages')document.getElementById('lmChangeLanguageBtn')?.click();else if(action==='reset')reset();else if(action==='exit')exit();});
  hub.querySelector('h1').focus();
 }
 function attach(){
  if(isolationError){const error=document.createElement('section');error.className='play-overlay';error.innerHTML='<div class="play-card"><h1>Review demo unavailable</h1><p>'+isolationError+'</p><button>Return to normal game</button></div>';document.body.appendChild(error);error.querySelector('button').onclick=exit;const app=document.querySelector('.app');if(app)app.inert=true;return;}
  if(!active())return;
  document.body.classList.add('play-review-demo');
  const banner=document.createElement('aside');banner.className='play-reviewer-banner';banner.setAttribute('aria-label','Temporary review demo');banner.innerHTML='<strong>Review demo · temporary sample progress</strong><span>No subscription · no changes to normal players</span><div><button data-review-tools>Demo tools</button><button data-review-exit>Exit demo</button></div>';document.body.prepend(banner);
  banner.querySelector('[data-review-tools]').onclick=open;banner.querySelector('[data-review-exit]').onclick=exit;
  const size=()=>document.documentElement.style.setProperty('--play-review-header',(banner.getBoundingClientRect().height+8)+'px');size();if(window.ResizeObserver)new window.ResizeObserver(size).observe(banner);
  document.addEventListener('click',event=>{const target=event.target.closest('input[type="file"],a[download],#exportBackupBtn,#importBackupInput,#playErase,#playCreate,#playExport');if(target){event.preventDefault();event.stopImmediatePropagation();window.alert?.('Progress transfer and device erasure are unavailable in the temporary demo. Exit demo first.');}},true);
  document.addEventListener('click',event=>{const link=event.target.closest('a[href]');if(!link)return;const url=new URL(link.href,window.location.href);if(url.origin===window.location.origin&&/\/(privacy|terms)\.html$/.test(url.pathname)){url.searchParams.set('reviewer',mode);link.href=url.href;}},true);
 }
 window.LanguageMinerPlayReviewer=Object.freeze({active,start,exit,reset,seed,blocked,open,failed:()=>!!isolationError,back(){if(hub&&!hub.hidden){close();return true;}return false;}});
 window.LanguageMinerPlayAccess=Object.freeze({tier:()=>active()?3:(window.LanguageMinerPlayBilling?.tier()||0)});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',attach,{once:true});else attach();
})();
