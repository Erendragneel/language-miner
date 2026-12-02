(() => {
 'use strict';
 const names=['Free player','Supporter','Companion Keeper','Settlement Founder'];
 const benefits=[
  'Cosmetic collections, animated character poses, outfits, hair, hats, accessories, rock and pickaxe skins, mine backgrounds, wallpapers, color themes, and achievement titles. In-game prices and unlock requirements still apply.',
  'Everything in Supporter, plus access to 11 companions with bonuses for XP, supplies, review, guardian rewards, treasure, or shop prices. Adopt companions with earned Nuggets.',
  'Everything in Companion Keeper, plus five settlement buildings, 25 upgrades, decorations and bonuses. Claim all eight current study games without spending Nuggets.'
 ];
 let current={tier:0,expiresAt:0,configured:false,message:'Connecting to Google Play…',products:[]};
 let panel,lastFocus;
 const reviewing=()=>window.LanguageMinerPlayReviewer?.active()===true;
 const canCheckout=()=>current.configured&&!reviewing();
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function tier(){return current.expiresAt>Date.now()?current.tier:0;}
 function close(){if(panel){panel.hidden=true;document.querySelector('.app').inert=false;lastFocus?.focus?.();}}
 function draw(){
  if(!panel)return;
  panel.innerHTML=`<div class="play-card"><span class="play-eyebrow">OPTIONAL GOOGLE PLAY SUBSCRIPTIONS</span><h1 tabindex="-1">Memberships</h1><p>Core language lessons stay free.</p><p role="status">${esc(current.message)}</p><p>Current access: <strong>${esc(names[tier()])}</strong></p>${benefits.map((description,i)=>{
   const p=current.products.find(p=>p.tier===i+1);
   return `<article class="play-membership"><h2>${esc(names[i+1])}</h2><p>${esc(description)}</p><strong>${p?.price?esc(p.price)+' / month':'Price available in Google Play'}</strong><button data-play-product="${esc(p?.id||'')}" ${canCheckout()&&p?.available?'':'disabled'}>Subscribe to ${esc(names[i+1])}</button></article>`;
  }).join('')}<p>Subscriptions renew monthly until cancelled. Google Play shows your local price and taxes before you confirm. Cancel in Google Play; access continues until the paid period ends. Restored purchases apply to local players using the same Google Play account. Saves never unlock a membership.</p><p>Choose one membership at a time. To change tiers, cancel the current subscription and choose another after it expires.</p>${current.configured?'':'<p>Purchases, restore, and subscription management are disabled in this preparation build. Free learning works offline.</p>'}<button id="playRestore" ${current.configured?'':'disabled'}>Restore purchases</button><button id="playManageSubscription" ${current.configured?'':'disabled'}>Manage subscription</button><button id="playMembershipClose">Back to game</button></div>`;
  if(reviewing()){const note=document.createElement('p');note.textContent='Review demo: all membership features are available with temporary sample progress. This is free demo access, not a Google Play subscription. No purchase or restore is available here.';panel.querySelector('.play-card').prepend(note);panel.querySelector('#playRestore').disabled=true;panel.querySelector('#playManageSubscription').disabled=true;}
  panel.querySelectorAll('[data-play-product]').forEach(b=>b.onclick=()=>{if(canCheckout()&&!b.disabled)window.LanguageMinerAndroid?.billingBuy?.(b.dataset.playProduct);});
  panel.querySelector('#playRestore').onclick=()=>{if(canCheckout())window.LanguageMinerAndroid?.billingRefresh?.();};
  panel.querySelector('#playManageSubscription').onclick=()=>{if(canCheckout())window.LanguageMinerAndroid?.billingManage?.();};
  panel.querySelector('#playMembershipClose').onclick=close;
 }
 function open(){
  window.LanguageMinerPlay?.save?.();
  if(!panel){panel=document.createElement('section');panel.id='playMemberships';panel.className='play-overlay';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Google Play memberships');document.body.appendChild(panel);}
  lastFocus=document.activeElement;panel.hidden=false;document.querySelector('.app').inert=true;draw();panel.querySelector('h1').focus();if(!reviewing())window.LanguageMinerAndroid?.billingRefresh?.();
 }
 function receive(payload){
  if(!payload||!Number.isInteger(payload.tier)||payload.tier<0||payload.tier>3)return;
  if(reviewing()){current={tier:0,expiresAt:0,configured:false,message:'Free review demo. No subscription is connected.',products:[]};draw();return;}
  const configured=payload.configured===true;
  current={...payload,configured,tier:configured?payload.tier:0,expiresAt:configured?payload.expiresAt:0};
  window.setJapaneseMinerVerifiedSupporterEntitlement?.({tier:tier(),source:'google-play',connected:tier()>0,verified_at:new Date().toISOString()});
  draw();
 }
 window.LanguageMinerPlayBilling=Object.freeze({open,receive,tier,back(){if(panel&&!panel.hidden){close();return true;}return false;}});
 window.openJapaneseMinerPatreon=open;
 setInterval(()=>{if(current.tier>0&&tier()===0)receive({...current,tier:0,message:'Membership expired. Restore purchases to check renewal.'});},1000);
 setInterval(()=>{if(document.visibilityState==='visible'&&!reviewing())window.LanguageMinerAndroid?.billingRefresh?.();},15*60*1000);
 document.addEventListener('click',event=>{
  const target=event.target.closest('[data-menu-action="patreon"],#openPatreonSupportBtn,.v6-coach-patreon,a[href$="#play-memberships"]');
  if(target){event.preventDefault();event.stopImmediatePropagation();open();}
 },true);
})();
