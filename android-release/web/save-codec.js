(function(root){
 'use strict';
 const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 function decode(text){
  if(typeof text!=='string'||text.length>16*1024*1024)throw Error('Choose a JSON game backup smaller than 16 MB.');
  const data=JSON.parse(text,(key,value)=>['__proto__','prototype','constructor'].includes(key)?undefined:value);
  if(!record(data))throw Error('This file is not a game backup.');
  let state,courses,name=data.profile?.name||'Imported player';
  if(data.format==='JapaneseMinerBackup'||data.format==='LanguageMinerPlayBackup'){state=data.state;courses=data.courseSettings;}
  else if(data.format==='LanguageMinerDataExport'){
   state=data.localGameplayState||data.cloudSave?.game_state;
   courses=record(data.localCourseSettings)&&Object.keys(data.localCourseSettings).length?data.localCourseSettings:data.cloudSave?.course_settings;
  }else throw Error('Use Export gameplay backup or Privacy & Safety → Export data in the web game.');
  if(!record(state)||!Array.isArray(state.stageXp)||!state.stageXp.every(x=>Number.isFinite(x)&&x>=0))throw Error('The backup has no valid gameplay progress. Nothing was changed.');
  if(courses!=null&&!record(courses))throw Error('Invalid course settings. Nothing was changed.');
  return {state,courses:record(courses)&&Object.keys(courses).length?courses:null,name:String(name).trim().slice(0,20)||'Imported player'};
 }
 const api=Object.freeze({decode});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.LanguageMinerSaveCodec=api;
})(typeof window==='undefined'?globalThis:window);
