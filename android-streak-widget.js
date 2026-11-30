/* Publish saved practice dates to the optional Android home-screen widget. */
(() => {
 'use strict';
 const MAX_DATES=4096,MAX_PROFILE_ID=256;
 let lastSnapshot='',lastProfileId='',cleared=false;
 function isolated(){
  try{return window.LANGUAGE_MINER_PREVIEW===true||window.LanguageMinerPlayReviewer?.active()===true;}
  catch{return true;}
 }
 function nativeBridge(){
  try{return window.LanguageMinerAndroid||null;}catch{return null;}
 }
 function dateKey(date){return `${String(date.getFullYear()).padStart(4,'0')}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
 function validDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(0);date.setHours(12,0,0,0);date.setFullYear(Number(value.slice(0,4)),Number(value.slice(5,7))-1,Number(value.slice(8,10)));
  return dateKey(date)===value;
 }
 function practiceDates(source){
  const dates=new Set(),today=dateKey(new Date());
  const include=value=>{if(validDate(value)&&value<=today)dates.add(value);};
  for(const key of ['studyDates','practiceDates'])if(Array.isArray(source[key]))for(const value of source[key])include(value);
  include(source.lastPracticeDate);
  return [...dates].sort().slice(-MAX_DATES);
 }
 function clear(){
  if(isolated())return false;
  const bridge=nativeBridge();if(typeof bridge?.clearPracticeStreak!=='function')return false;
  if(cleared)return true;
  try{bridge.clearPracticeStreak();lastSnapshot='';lastProfileId='';cleared=true;return true;}catch{return false;}
 }
 function sync(){
  if(isolated())return false;
  const bridge=nativeBridge();if(typeof bridge?.updatePracticeStreak!=='function')return false;
  let profileId='';
  try{profileId=window.japaneseMinerActiveProfile?.()?.id||'';}catch{return false;}
  // A locked startup has no active player yet. Keep the last saved reminder
  // until a real player is loaded or the explicit logout event clears it.
  if(typeof profileId!=='string'||!profileId||profileId.length>MAX_PROFILE_ID||profileId.startsWith('review-demo-'))return false;
  let source;
  try{
   const raw=window.localStorage.getItem('jm_profile_'+profileId);
   source=raw===null?{}:JSON.parse(raw);
   if(!source||typeof source!=='object'||Array.isArray(source))throw Error('Invalid saved player');
  }catch{
   // A failed read must not replace durable dates with guessed session data.
   // On a player switch, also avoid retaining the previous player's reminder.
   if(lastProfileId!==profileId)clear();
   return false;
  }
  const snapshot=JSON.stringify({version:1,profileId,practiceDates:practiceDates(source)});
  if(snapshot===lastSnapshot)return true;
  try{bridge.updatePracticeStreak(snapshot);lastSnapshot=snapshot;lastProfileId=profileId;cleared=false;return true;}catch{return false;}
 }
 for(const name of ['jm-profile-loaded','lm-player-progress-saved','lm-cloud-save-applied','focus','pageshow'])window.addEventListener(name,sync);
 window.addEventListener('jm-profile-logged-out',clear);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sync,{once:true});else sync();
 window.LanguageMinerAndroidStreak=Object.freeze({sync,clear});
})();
