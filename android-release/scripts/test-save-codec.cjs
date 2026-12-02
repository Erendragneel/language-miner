const assert=require('node:assert/strict'),{decode}=require('../web/save-codec.js');
const state={stageXp:[320,42,0],gems:17,selectedTitle:'Beta Tester',v5:{ownedCompanions:['mole']},notebook:[{text:'My note'}]};
const courses={learning:'es',known:'en',progress:{es:{xp:100}},placements:{es:{status:'tested'}}};
for(const payload of [
 {format:'JapaneseMinerBackup',state,courseSettings:courses},
 {format:'LanguageMinerPlayBackup',state,courseSettings:courses},
 {format:'LanguageMinerDataExport',localGameplayState:state,localCourseSettings:courses},
 {format:'LanguageMinerDataExport',cloudSave:{game_state:state,course_settings:courses}},
 {format:'LanguageMinerDataExport',localGameplayState:state,localCourseSettings:courses,cloudSave:{game_state:{stageXp:[0]}}}
]){const result=decode(JSON.stringify(payload));assert.deepEqual(result.state,state);assert.deepEqual(result.courses,courses);}
assert.equal(decode(JSON.stringify({format:'JapaneseMinerBackup',state})).courses,null);
assert.throws(()=>decode(' '.repeat(16*1024*1024+1)));
for(const value of ['null','{}','bad json',JSON.stringify({format:'JapaneseMinerBackup',state:{stageXp:[-1]}}),JSON.stringify({format:'JapaneseMinerBackup',state,courseSettings:[]})])assert.throws(()=>decode(value));
const polluted=decode('{"format":"JapaneseMinerBackup","state":{"stageXp":[1],"__proto__":{"polluted":true}}}');assert.equal({}.polluted,undefined);assert.equal(Object.hasOwn(polluted.state,'__proto__'),false);
console.log('PASS current and legacy gameplay/full-privacy backups, course progress, malformed files, prototype safety');
