'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','android-streak-widget.js'),'utf8');
function fixture({profile={id:'player-a',name:'Private nickname',email:'private@example.invalid'},saved={studyDates:['2026-11-23']},preview=false,demo=false,ready='complete',native=true}={}){
 const listeners=new Map(),documentListeners=new Map(),updates=[],clears=[],storage=new Map();
 let current=profile,readError=false,updateError=false,clearError=false,now='2026-11-24T12:00:00';
 if(profile&&saved!==undefined)storage.set('jm_profile_'+profile.id,typeof saved==='string'?saved:JSON.stringify(saved));
 const add=(map,name,callback)=>{if(!map.has(name))map.set(name,[]);map.get(name).push(callback);};
 class FixtureDate extends Date{constructor(...args){super(...(args.length?args:[now]));}}
 const document={readyState:ready,hidden:false,addEventListener:(name,callback)=>add(documentListeners,name,callback)};
 const window={LANGUAGE_MINER_PREVIEW:preview,LanguageMinerPlayReviewer:{active:()=>demo},japaneseMinerActiveProfile:()=>current,
  addEventListener:(name,callback)=>add(listeners,name,callback),
  localStorage:{getItem(key){if(readError)throw Error('storage unavailable');return storage.get(key)??null;},setItem(){throw Error('Widget must not write player saves');},removeItem(){throw Error('Widget must not remove player saves');},clear(){throw Error('Widget must not erase player saves');}},
 };
 if(native)window.LanguageMinerAndroid={updatePracticeStreak(json){if(updateError)throw Error('native unavailable');updates.push(JSON.parse(json));},clearPracticeStreak(){if(clearError)throw Error('native unavailable');clears.push(true);}};
 vm.runInNewContext(source,{window,document,Date:FixtureDate,console});
 return {window,document,storage,updates,clears,event(name){for(const callback of listeners.get(name)||[])callback({type:name});},documentEvent(name){for(const callback of documentListeners.get(name)||[])callback({type:name});},profile(value){current=value;},readError(value){readError=value;},updateError(value){updateError=value;},clearError(value){clearError=value;},now(value){now=value;}};
}
let count=0;
function scenario(label,run){run();count++;console.log('PASS '+label);}
scenario('only durable calendar dates cross the native bridge; private profile fields never do',()=>{
 const test=fixture({saved:{studyDates:['2026-11-23','2026-11-24','2026-11-24','2026-02-30','2026-11-25',null,32],practiceDates:['2024-02-29','2025-02-29','2026-11-22'],lastPracticeDate:'2026-11-21',practiceStreak:999,email:'secret',name:'secret'}});
 assert.deepEqual(test.updates,[{version:1,profileId:'player-a',practiceDates:['2024-02-29','2026-11-21','2026-11-22','2026-11-23','2026-11-24']}]);
 for(const name of ['focus','pageshow','lm-player-progress-saved','lm-cloud-save-applied'])test.event(name);
 assert.equal(test.updates.length,1,'unchanged dates do not repeatedly write native preferences');
 assert(!JSON.stringify(test.updates).includes('secret'));
});
scenario('successful save and cloud events refresh persisted dates without using unsaved session values',()=>{
 const test=fixture();const before=test.storage.get('jm_profile_player-a');
 test.event('lm-player-progress-save-failed');assert.equal(test.updates.length,1);assert.equal(test.storage.get('jm_profile_player-a'),before);
 test.storage.set('jm_profile_player-a',JSON.stringify({studyDates:['2026-11-23','2026-11-24']}));
 test.event('lm-player-progress-saved');assert.deepEqual(test.updates.at(-1).practiceDates,['2026-11-23','2026-11-24']);
 test.storage.set('jm_profile_player-a',JSON.stringify({studyDates:['2026-11-22','2026-11-23','2026-11-24']}));
 test.event('lm-cloud-save-applied');assert.equal(test.updates.at(-1).practiceDates.length,3);
});
scenario('real profile switching replaces the reminder, and a new player starts with no practice dates',()=>{
 const test=fixture();test.storage.set('jm_profile_player-b',JSON.stringify({practiceDates:['2026-11-20']}));
 test.profile({id:'player-b',name:'another private name'});test.event('jm-profile-loaded');
 assert.deepEqual(test.updates.at(-1),{version:1,profileId:'player-b',practiceDates:['2026-11-20']});
 test.profile({id:'new-player'});test.event('jm-profile-loaded');assert.deepEqual(test.updates.at(-1),{version:1,profileId:'new-player',practiceDates:[]});
});
scenario('ordinary locked startup retains native dates; explicit logout clears them exactly once',()=>{
 const test=fixture({profile:null});assert.equal(test.updates.length,0);assert.equal(test.clears.length,0);
 test.event('focus');test.event('pageshow');assert.equal(test.clears.length,0);
 test.event('jm-profile-logged-out');test.event('jm-profile-logged-out');assert.equal(test.clears.length,1);
 test.profile({id:'player-a'});test.storage.set('jm_profile_player-a','{}');test.event('jm-profile-loaded');assert.equal(test.updates.length,1);
 test.profile(null);test.event('jm-profile-logged-out');assert.equal(test.clears.length,2);
});
scenario('preview and temporary demo sessions cannot update or clear real widget progress',()=>{
 for(const options of [{preview:true},{demo:true},{profile:{id:'review-demo-20261015'}}]){
  const test=fixture(options);test.event('jm-profile-loaded');test.event('lm-player-progress-saved');test.event('focus');
  assert.equal(test.updates.length,0);
  if(options.preview||options.demo){test.event('jm-profile-logged-out');assert.equal(test.clears.length,0);}
 }
});
scenario('late DOM initialization syncs after player activation, including browser visibility recovery',()=>{
 const test=fixture({profile:null,ready:'loading'});test.profile({id:'player-a'});test.storage.set('jm_profile_player-a','{"studyDates":["2026-11-24"]}');
 test.documentEvent('DOMContentLoaded');assert.equal(test.updates.length,1);
 test.storage.set('jm_profile_player-a','{"studyDates":["2026-11-23","2026-11-24"]}');
 test.document.hidden=true;test.documentEvent('visibilitychange');assert.equal(test.updates.length,1);
 test.document.hidden=false;test.documentEvent('visibilitychange');assert.equal(test.updates.length,2);
});
scenario('malformed saves and storage failures retain same-player durable dates and recover on retry',()=>{
 const test=fixture();test.storage.set('jm_profile_player-a','{broken');test.event('lm-player-progress-saved');
 assert.equal(test.updates.length,1);assert.equal(test.clears.length,0);
 test.readError(true);test.event('focus');assert.equal(test.updates.length,1);test.readError(false);
 test.profile({id:'player-b'});test.storage.set('jm_profile_player-b','[]');test.event('jm-profile-loaded');assert.equal(test.clears.length,1,'invalid switched player does not display earlier player streak');
 test.storage.set('jm_profile_player-b','{"studyDates":["2026-11-24"]}');test.event('focus');assert.equal(test.updates.at(-1).profileId,'player-b');
});
scenario('native exceptions are isolated and failed writes or clears retry on the next event',()=>{
 const test=fixture();test.updateError(true);test.storage.set('jm_profile_player-a','{"studyDates":["2026-11-24"]}');test.event('lm-player-progress-saved');assert.equal(test.updates.length,1);
 test.updateError(false);test.event('focus');assert.equal(test.updates.length,2);
 test.clearError(true);test.event('jm-profile-logged-out');assert.equal(test.clears.length,0);
 test.clearError(false);test.event('jm-profile-logged-out');assert.equal(test.clears.length,1);
});
scenario('regular web browsers need no native APIs or storage permissions',()=>{
 const test=fixture({native:false});test.readError(true);test.event('focus');test.event('jm-profile-logged-out');
 assert.equal(test.updates.length,0);assert.equal(test.clears.length,0);
});
scenario('large histories retain the newest 4096 valid dates and fit the 64 KiB native contract',()=>{
 const dates=[];for(let index=0;index<5000;index++){const date=new Date(2000,0,1+index,12);dates.push(`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`);}
 const test=fixture({saved:{studyDates:dates}}),snapshot=test.updates[0];
 assert.equal(snapshot.practiceDates.length,4096);assert.equal(snapshot.practiceDates[0],dates[904]);assert.equal(snapshot.practiceDates.at(-1),dates.at(-1));assert(Buffer.byteLength(JSON.stringify(snapshot),'utf8')<64*1024);
});
scenario('date rollover drops future dates until saved local calendar dates become current',()=>{
 const test=fixture({saved:{studyDates:['2026-11-24','2026-11-25']}});assert.deepEqual(test.updates[0].practiceDates,['2026-11-24']);
 test.now('2026-11-25T00:01:00');test.event('focus');assert.deepEqual(test.updates.at(-1).practiceDates,['2026-11-24','2026-11-25']);
});
console.log(`${count} Android widget bridge scenarios passed`);
