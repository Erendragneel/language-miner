(() => {
 'use strict';
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const courseKey=name=>'lm_multilingual_functional_preview_v1:local:'+name;
 let overlay,returnFocus;
 function localProfiles(){return readProfiles().filter(p=>p.playEdition===true&&!p.cloudUserId);}
 function persist(){if(activeProfileId)return save();}
 function uniqueName(input){const base=String(input||'Player').trim().slice(0,20)||'Player';let name=base,n=2;const names=readProfiles().map(p=>p.name);while(names.includes(name))name=base.slice(0,15)+' '+n++;return name;}
 function open(){
  if(window.LanguageMinerPlayReviewer?.active())return window.LanguageMinerPlayReviewer.open();
  persist();returnFocus=document.activeElement;
  overlay.hidden=false;
  document.querySelector('.app').inert=true;
  overlay.querySelector('#playProfiles').innerHTML=localProfiles().map(p=>`<button class="play-profile" data-profile="${esc(p.id)}">Continue as ${esc(p.name)}</button>`).join('');
  overlay.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>activate(localProfiles().find(p=>p.id===b.dataset.profile)));
  overlay.querySelector('#playExport').disabled=!activeProfileId;
  overlay.querySelector('#playClose').hidden=!activeProfileId;
  overlay.querySelector('#playStatus').textContent='';
  overlay.querySelector('h1').focus();
 }
 function close(){overlay.hidden=true;document.querySelector('.app').inert=false;returnFocus?.focus?.();}
 function activate(profile){
  if(!profile)return false;
  if(window.LanguageMinerPlayReviewer?.active()&&profile.id!=='review-demo-20261015')window.LanguageMinerPlayReviewer.blocked('switch to normal players');
  persist();
  if(activeProfileId&&activeProfileId!==profile.id){
   // Reload ends the previous player's lesson/audio/timer sessions before switching.
   localStorage.setItem('jm_active_profile',profile.id);location.reload();return false;
  }
  loadProfile(profile);close();return true;
 }
 function addProfile(name,imported){
  if(window.LanguageMinerPlayReviewer?.active())window.LanguageMinerPlayReviewer.blocked('create or import normal players');
  const profile={id:'play-'+crypto.randomUUID(),name:uniqueName(name),playEdition:true};
  const profiles=readProfiles();
  // Validate/parse happens before this function. Existing saves are never replaced.
  try{
   if(imported){
    localStorage.setItem('jm_profile_'+profile.id,JSON.stringify(imported.state));
    if(imported.courses)localStorage.setItem(courseKey(profile.name),JSON.stringify(imported.courses));
   }
   writeProfiles([...profiles,profile]);
  }catch(error){localStorage.removeItem('jm_profile_'+profile.id);localStorage.removeItem(courseKey(profile.name));throw Error('Device storage is full. No existing profile was changed.');}
  if(!activate(profile))return profile;
  if(imported?.courses)window.LanguageMinerCourseCloud?.importCurrent?.(imported.courses,{reset:true});
  persist();
  return profile;
 }
 function claimDailyGolem(expectedDay,expectedProfile){
  const profile=localProfiles().find(item=>item.id===activeProfileId);
  const today=new Date().toISOString().slice(0,10);
  if(!profile?.playEdition||profile.cloudUserId||profile.id!==activeProfileId||profile.id!==expectedProfile)throw Error('Player changed');
  if(today!==expectedDay)throw Error('A new game day has started');
  const key=profileStorageKey(profile.id);
  const stored=JSON.parse(localStorage.getItem(key)||'null');
  if(stored?.dailyGolem?.lastClaim>=today)throw Error('Reward already saved');
  const {record,reward}=window.LanguageMinerDailyGolemModel.claim(state.dailyGolem,today);
  const candidate=JSON.parse(JSON.stringify(state));candidate.dailyGolem=record;
  candidate.hints=Number(candidate.hints||0)+Number(reward.hints||0);
  candidate.shields=Number(candidate.shields||0)+Number(reward.shields||0);
  let remaining=Number(reward.nuggets||0);
  for(let i=gemTiers.length-1;i>=0;i--){const gem=gemTiers[i],count=Math.floor(remaining/gem.value);if(count){candidate.gemInventory[gem.name]=Number(candidate.gemInventory[gem.name]||0)+count;remaining-=count*gem.value;}}
  // Receipt and inventory are one local-storage write. On a storage error,
  // leave live state unchanged so retry cannot grant an unpersisted reward.
  localStorage.setItem(key,JSON.stringify(candidate));
  state=candidate;
  render();
  window.dispatchEvent(new Event('lm-player-progress-saved'));
  return reward;
 }
 function backup(){
  if(window.LanguageMinerPlayReviewer?.active())window.LanguageMinerPlayReviewer.blocked('export temporary demo progress');
  if(!activeProfileId)throw Error('Choose a player first.');persist();
  return {format:'LanguageMinerPlayBackup',version:'1.0',exportedAt:new Date().toISOString(),profile:{name:window.japaneseMinerActiveProfile().name},state:JSON.parse(JSON.stringify(state)),courseSettings:window.LanguageMinerCourseCloud?.exportCurrent?.()||{}};
 }
 function exportBackup(){
  const text=JSON.stringify(backup(),null,2);
  if(window.LanguageMinerAndroid){window.LanguageMinerAndroid.saveBackup(text);return;}
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='language-miner-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
 }
 async function importBackup(file){
  if(window.LanguageMinerPlayReviewer?.active())window.LanguageMinerPlayReviewer.blocked('import player progress');
  if(!file)return;if(file.size>16*1024*1024)throw Error('Choose a backup smaller than 16 MB.');
  const decoded=window.LanguageMinerSaveCodec.decode(await file.text());
  if(!confirm('Import this backup as a new player? Your existing players and web/cloud progress will stay saved.'))return;
  const profile=addProfile(decoded.name,decoded);
  setMessage(decoded.courses?'Backup imported. Gameplay and course progress are ready.':'Gameplay imported. This older backup has no course settings; use a full Privacy & Safety export from the web game to transfer other languages.',decoded.courses?'correct':'');
  return profile;
 }
 function back(){
  if(window.LanguageMinerPlayReviewer?.back())return true;
  if(window.LanguageMinerPlayBilling?.back())return true;
  if(window.LanguageMinerPlayHeartReward?.back())return true;
  if(!overlay.hidden){if(activeProfileId)close();else return false;return true;}
  const dialogs=[...document.querySelectorAll('.open')].reverse();
  for(const dialog of dialogs){const button=dialog.querySelector('[data-v6-close],.v5-close,.menu-close,.v6-close,button[aria-label^="Close"],button[id^="close"],button[id$="Close"],#lmFlowClose');if(button){button.click();return true;}}
  const menu=document.getElementById('gameMenuOverlay');if(menu?.classList.contains('open')){closeGameMenu();return true;}
  return false;
 }
 function init(){
  if(window.LanguageMinerPlayReviewer?.failed())return;
  overlay=document.createElement('section');overlay.id='playProfileManager';overlay.className='play-overlay';overlay.hidden=true;
  overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','playTitle');
  overlay.innerHTML=`<div class="play-card"><span class="play-eyebrow">LANGUAGE MINER · ON-DEVICE EDITION</span><h1 id="playTitle" tabindex="-1">Your next language adventure</h1><p>Choose a player or start a new one. Progress stays on this device. No email address is needed.</p><div id="playProfiles"></div><label>Player nickname<input id="playName" maxlength="20" placeholder="Choose a nickname" autocomplete="off"></label><button id="playCreate" class="primary">Start a new player</button><hr><h2>Bring your progress</h2><p>In the web game, open Player → Privacy &amp; Safety → Export data. Choose that JSON file below. Import creates a new player and keeps your other saves.</p><label>Import a backup<input id="playImport" type="file" accept=".json,application/json"></label><button id="playExport">Export current player's backup</button><p>Back up before uninstalling or changing devices. This edition does not sync with the web game.</p><p><a href="privacy.html">Privacy &amp; support</a> · <a href="THIRD-PARTY-NOTICES.txt">Game credits</a> · <a href="ANDROID-NOTICES.txt">Android library licenses</a></p><button id="playErase" class="play-danger">Erase all progress on this device</button><div id="playStatus" class="play-status" role="status"></div><button id="playClose">Back to game</button></div>`;
  document.body.appendChild(overlay);
  const reviewerStart=document.createElement('button');reviewerStart.id='playStartReviewDemo';reviewerStart.textContent='Start free review demo';reviewerStart.onclick=()=>window.LanguageMinerPlayReviewer?.start();overlay.querySelector('.play-card').appendChild(reviewerStart);
  const status=message=>overlay.querySelector('#playStatus').textContent=message;
  overlay.querySelector('#playCreate').onclick=()=>{try{addProfile(overlay.querySelector('#playName').value);}catch(e){status(e.message);}};
  overlay.querySelector('#playImport').onchange=async event=>{try{await importBackup(event.target.files[0]);}catch(e){status(e.message);}finally{event.target.value='';}};
  overlay.querySelector('#playExport').onclick=()=>{try{exportBackup();}catch(e){status(e.message);}};
  overlay.querySelector('#playClose').onclick=close;
  overlay.querySelector('#playErase').onclick=()=>{if(window.LanguageMinerPlayReviewer?.active())window.LanguageMinerPlayReviewer.blocked('erase device progress');if(confirm('Erase ALL players and progress in this Android edition? Export a backup first. Your web/cloud saves will not be deleted.')){activeProfileId=null;localStorage.clear();window.dispatchEvent(new Event('jm-profile-logged-out'));location.reload();}};
  const toolbar=document.createElement('div');toolbar.className='play-toolbar';toolbar.innerHTML='<button id="playManage">Players &amp; backups</button><button id="playPrivacy">Privacy</button>';
  document.querySelector('.app > header').insertAdjacentElement('afterend',toolbar);
  toolbar.querySelector('#playManage').onclick=open;toolbar.querySelector('#playPrivacy').onclick=()=>location.href=window.LanguageMinerPlayReviewer?.active()?'privacy.html?reviewer=demo':'privacy.html';
  const memberships=document.createElement('button');memberships.textContent='Memberships';memberships.id='playMembershipButton';memberships.onclick=()=>window.LanguageMinerPlayBilling?.open();toolbar.appendChild(memberships);
  const reviewButton=document.createElement('button');reviewButton.id='playReviewDemoButton';reviewButton.textContent=window.LanguageMinerPlayReviewer?.active()?'Demo tools':'Review demo';reviewButton.onclick=()=>window.LanguageMinerPlayReviewer?.open();toolbar.appendChild(reviewButton);
  window.languageMinerShowSignIn=open;
  window.openLanguageMinerAccountSupport=open;
  window.openLanguageMinerMyProgress=()=>window.openLanguageMinerStats?.();
  document.getElementById('headerStatsBtn').onclick=window.openLanguageMinerMyProgress;
  window.openJapaneseMinerPatreon=()=>window.LanguageMinerPlayBilling?.open();
  window.openLanguageMinerPrivacy=open;
  const demoProfile=window.LanguageMinerPlayReviewer?.seed();
  const active=demoProfile||localProfiles().find(p=>p.id===localStorage.getItem('jm_active_profile'));
  if(active)activate(active);else {setAuthOverlayVisible(false);open();}
  // Prevent stale web-only controls inserted by the existing menu/localization layers.
  document.addEventListener('click',event=>{
   const link=event.target.closest('a[href]');
   if(link){const u=new URL(link.href,location.href);if(u.origin!==location.origin&&!u.protocol.startsWith('blob')){event.preventDefault();event.stopImmediatePropagation();}}
   const b=event.target.closest('button');
   if(b?.matches('[data-feature-open="account"],[data-adventure="account"],[data-adventure="logout"]')){event.preventDefault();event.stopImmediatePropagation();closeGameMenu();open();return;}
   if(b?.matches('[data-v6-menu="help"]')){event.preventDefault();event.stopImmediatePropagation();closeGameMenu();window.LanguageMinerGameGuide?.open();}
  },true);
 }
 window.LanguageMinerPlay=Object.freeze({open,back,save:persist,backup,importBackup,claimDailyGolem});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
