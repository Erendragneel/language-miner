'use strict';
// Use production lesson/migration/review functions and the shipped word banks.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8'),game=read('game-6460.js'),shared=read('multilingual-preview.js');
const plain=value=>JSON.parse(JSON.stringify(value));
function between(source,start,end){const from=source.indexOf(start),to=source.indexOf(end,from+start.length);assert(from>=0&&to>from,start);return source.slice(from,to);}
const languages=['en','es','ru','ja','ko','zh','it','fr','de','pt','vi','th','tr','id','pl','el','uk'];
const c={console,window:{},stages:Array.from({length:7},(_,index)=>({label:'Stage '+index})),known:'en',learning:'ko',selectedCourseMine:1,state:{},MULTILINGUAL_LESSON_MASTERY_REQUIREMENT:75,MULTILINGUAL_REVIEW_QUESTION_TARGET:25,shuffled:values=>[...values],QUESTION_PROMPTS:{en:(meaning,language)=>meaning+' / '+language},targetName:()=>c.learning};
vm.createContext(c);
for(const file of ['n5-vocabulary-1000.js','multilingual-course-data.js','travel-phrases-200.js','pronunciation-pack.js','picture-pronunciation.js','vocabulary-safety.js','vocabulary-sense-fixes.js','wording-resolutions.js','audio-form-corrections.js','language-quality.js'])vm.runInContext(read(file),c,{filename:file});
// The real native word lists supply stable source/mastery IDs for every mine.
const courseStart=game.indexOf('const JLPT_COURSES={'),courseEnd=game.indexOf('\n};',courseStart)+3;
vm.runInContext(game.slice(courseStart,courseEnd),c);
c.jlptVocabularyWords=stage=>{
 const rows=Number(stage)===2?c.window.N5_VOCABULARY_1000:vm.runInContext(`JLPT_COURSES[${Number(stage)}]?.vocab||[]`,c);
 return rows.map((row,index)=>({jp:row[0],reading:row[1],en:row[2],masteryId:Number(stage)===2?'vocab:'+index:`jlpt${stage}:vocab:${index}`}));
};
vm.runInContext(between(game,'const JLPT_VOCABULARY_LESSON_SIZE=','const JLPT_SECTION_SPECS='),c);
vm.runInContext(between(game,'function migrateJlptVocabularyLessonLayout(','function currentJlptSection('),c);
vm.runInContext(between(game,'function vocabularyMasteryIdForQuestion(','function renderVocabularyLessonPreview('),c);
vm.runInContext(between(game,'function questionMasteryScore(','function stageMastery('),c);
c.academyVocabularyBank=()=>c.jlptVocabularyWords(2);c.v3VocabId=index=>'vocab:'+index;c.jlptMasteryId=(section,index,stage)=>`jlpt${stage}:${section}:${index}`;
vm.runInContext(between(game,'function jlptVocabularyLevels(','function jlptVocabularyLevelMastery('),c);
vm.runInContext(between(game,'function jlptVocabularyLevelUnlocked(','function highestUnlockedJlptVocabularyLevel('),c);
vm.runInContext(between(shared,'  function multilingualCourseData(){','  function courseMasteryId('),c);
vm.runInContext(between(shared,'  function courseMasteryId(','  function courseSectionMastery('),c);
vm.runInContext(between(shared,'  function courseLessonUnlocked(','  function pendingLessonCopy('),c);
c.isStageUnlocked=()=>true;c.completedJapaneseMine=()=>false;c.jlptVocabularyLevelMastery=(stage,index)=>{const items=c.jlptVocabularyLevels(stage)[index]||[];return items.length?Math.round(items.reduce((sum,item)=>sum+Number(c.state.n5AcademyMastery?.[item.masteryId]||0),0)/items.length):0;};
c.jlptReviewCheckpointPassed=(stage,section,lesson)=>c.state.jlptReviewCheckpoints?.[`${stage}:${section}:${lesson}`]?.passed===true;
c.courseMineUnlocked=()=>true;c.courseMinePreviouslyPassed=()=>false;c.languageProgress=()=>c.progress;c.courseBossDefeated=()=>false;
vm.runInContext(between(shared,'  function courseBossOptions(','  function buildCourseBossDeck('),c);
vm.runInContext(between(shared,'  function buildCourseReviewDeck(','  function clearCourseReviewClock('),c);

for(let stage=2;stage<7;stage++){
 const words=c.jlptVocabularyWords(stage),portions=c.jlptVocabularyLevels(stage);
 assert(portions.every(items=>items.length>0&&items.length<=10));assert.deepEqual(plain(portions.flat()),plain(words));
 if(stage===2){assert.equal(words.length,1000);assert.equal(portions.length,100);}
}
for(const language of languages){
 const known=language==='en'?'es':'en';let total=0;
 for(let mine=1;mine<=6;mine++){
  const portions=c.courseSectionLessonsFor(language,'vocabulary',mine,known),all=portions.flat();
  assert(portions.every(items=>items.length<=10));assert.equal(new Set(all.map(item=>item.id)).size,all.length);
  const expected=c.splitEvenly(c.window.LANGUAGE_MINER_MULTILINGUAL_COURSE_DATA.vocabulary,6)[mine-1].filter(item=>c.window.LanguageMinerVocabulary.available(item,language,known)!==false);
  assert.deepEqual(plain(all.map(item=>item.id)),plain(expected.map(item=>item.id)));total+=all.length;
 }
 assert.equal(total,c.window.LANGUAGE_MINER_MULTILINGUAL_COURSE_DATA.vocabulary.filter(item=>c.window.LanguageMinerVocabulary.available(item,language,known)!==false).length);
 // A review still contains 25 graded questions, restricted to its two portions.
 c.learning=language;c.known=known;c.QUESTION_PROMPTS[known]=(meaning,target)=>meaning+' / '+target;
 const items=c.courseSectionLessonsFor(language,'vocabulary',1,known).slice(0,2).flat(),ids=new Set(items.map(item=>item.id)),deck=c.buildCourseReviewDeck(1,'vocabulary',2);
 assert.equal(deck.length,25);assert(deck.every(question=>ids.has(question.item.id)&&question.options.includes(question.answer)));
}

for(const oldSize of [25,50]){
 const saved={jlptVocabularyLessonSize:oldSize,jlptVocabularyLevel:{2:3},n5AcademyMastery:{},jlptReviewCheckpoints:{'2:vocabulary:2':{passed:true,best:88,fastestTimeMs:80000,passedAt:123},'2:vocabulary:4':{passed:false,best:60},'2:grammar:2':{passed:true,best:100}}};
 for(let index=0;index<oldSize*2;index++)saved.n5AcademyMastery['vocab:'+index]=index%4?100:0;
 const originalMastery=JSON.stringify(saved.n5AcademyMastery),original=plain(saved.jlptReviewCheckpoints);
 assert.equal(c.migrateJlptVocabularyLessonLayout(saved),true);assert.equal(saved.jlptVocabularyLessonSize,10);assert.equal(saved.jlptVocabularyLevel[2],Math.floor(3*oldSize/10));
 assert.equal(JSON.stringify(saved.n5AcademyMastery),originalMastery,'Migration never inflates or deletes word mastery');
 assert.deepEqual(plain(saved.jlptVocabularyLegacyCheckpoints),{'2:vocabulary:2':original['2:vocabulary:2'],'2:vocabulary:4':original['2:vocabulary:4']});
 assert.deepEqual(plain(saved.jlptReviewCheckpoints['2:grammar:2']),original['2:grammar:2']);
 for(let lesson=2;lesson<=Math.floor(oldSize*2/20)*2;lesson+=2){const checkpoint=saved.jlptReviewCheckpoints[`2:vocabulary:${lesson}`];assert.equal(checkpoint.passed,true);assert.equal(checkpoint.sourceCheckpoint,'2:vocabulary:2');assert.equal(checkpoint.fastestTimeMs,0,'A differently sized quiz cannot inherit a fastest-time record');}
 assert.equal(saved.jlptReviewCheckpoints[`2:vocabulary:${Math.floor(oldSize*2/20)*2+2}`],undefined,'A failed old test does not create a passing gate');
 assert(saved.jlptVocabularyLegacyUnlocked[2].includes(Math.ceil(oldSize*4/10)-1),'Every word in the previously selected portion remains accessible');
 c.state=saved;assert.equal(c.jlptVocabularyLevelUnlocked(2,Math.ceil(oldSize*4/10)-1),true,'The real unlock guard honors historical lesson access');
 const once=JSON.stringify(saved);assert.equal(c.migrateJlptVocabularyLessonLayout(saved),false);assert.equal(JSON.stringify(saved),once,'Migration runs once across reload/cloud/import');
}
const oldest={jlptVocabularyLevel:{2:2},jlptReviewCheckpoints:{}};c.migrateJlptVocabularyLessonLayout(oldest);assert.equal(oldest.jlptVocabularyLevel[2],10,'Unmarked historical saves used 50-word lessons');
c.questions=c.jlptVocabularyWords(2).slice(0,25).map((word,index)=>({id:'legacy-'+index,stage:2,vocabularyKey:word.jp}));
const questionOnly={jlptVocabularyLessonSize:25,jlptVocabularyLevel:{2:0},jlptReviewCheckpoints:{},questionStats:Object.fromEntries(c.questions.map(question=>[question.id,{attempts:3,correct:3}]))};
c.migrateJlptVocabularyLessonLayout(questionOnly);assert.equal(questionOnly.n5AcademyMastery['vocab:24'],100);assert(questionOnly.jlptVocabularyLegacyUnlocked[2].includes(4),'Question-only mastery is imported before calculating old lesson access');
const fresh={jlptVocabularyLevel:{},jlptReviewCheckpoints:{}};c.migrateJlptVocabularyLessonLayout(fresh);assert.deepEqual(plain(fresh.jlptVocabularyLegacyUnlocked),{},'A new player receives no historical access grants');
c.state=fresh;assert.equal(c.jlptVocabularyLevelUnlocked(2,2),false,'Fresh players still need mastery and a review before the third portion');

for(const language of languages){
 const saved={selectedMine:1,selectedSection:'vocabulary',selectedLesson:3,courseMastery:{},reviewCheckpoints:{'1:vocabulary:2':{passed:true,best:80,fastestTimeMs:70000,rewardNuggets:5000,rewardClaimedAt:123},'1:vocabulary:4':{passed:false,best:60},'1:grammar:2':{passed:true,best:95}},bossDefeatedByMine:{0:true}};
 const rows=c.splitEvenly(c.window.LANGUAGE_MINER_MULTILINGUAL_COURSE_DATA.vocabulary,6)[0];for(const item of rows.slice(0,50))saved.courseMastery['vocabulary:'+item.id]=100;
 const before=JSON.stringify(saved.courseMastery);assert.equal(c.migrateCourseVocabularyLessonLayout(saved,language,language==='en'?'es':'en'),true);
 assert.equal(saved.selectedLesson,7);assert.equal(JSON.stringify(saved.courseMastery),before);assert.equal(saved.vocabularyLessonSize,10);assert(saved.vocabularyLegacyUnlockedByMine[1].includes(9),'The full old selected portion stays replayable');
 for(const lesson of [2,4]){const record=saved.reviewCheckpoints['1:vocabulary:'+lesson];assert.equal(record.passed,true);assert.equal(record.rewardClaimedAt,123,'Mapped checkpoints retain first-pass claim protection');assert.equal(record.fastestTimeMs,0);}
 assert.equal(saved.reviewCheckpoints['1:vocabulary:6'],undefined);assert.equal(saved.reviewCheckpoints['1:grammar:2'].best,95);assert.equal(saved.vocabularyLegacyCheckpoints['1:vocabulary:2'].fastestTimeMs,70000);assert.equal(saved.bossDefeatedByMine[0],true);
 c.learning=language;c.known=language==='en'?'es':'en';c.progress=saved;assert.equal(c.courseLessonUnlocked('vocabulary',9,1),true,'Shared lesson unlocks preserve the rest of the previously selected portion');
 const once=JSON.stringify(saved);assert.equal(c.migrateCourseVocabularyLessonLayout(saved,language,'en'),false);assert.equal(JSON.stringify(saved),once);
}
const freshCourse={answered:0,courseMastery:{}};c.migrateCourseVocabularyLessonLayout(freshCourse,'ko','en');assert.deepEqual(plain(freshCourse.vocabularyLegacyUnlockedByMine),{});
c.learning='ko';c.known='en';c.progress=freshCourse;assert.equal(c.courseLessonUnlocked('vocabulary',2,1),false,'New shared-course players retain normal mastery/checkpoint gates');
assert.match(game,/\[\['vocabulary',10\],\['grammar',10\]/,'Learner reports use the same portion size');
assert.match(read('v6.js'),/100 Vocabulary lessons with 10 words per session/);
const plans=[...read('interface-localization.js').matchAll(/vocabularyPlan:'((?:\\.|[^'])*)'/g)].map(match=>match[1]);assert(plans.length>=9);assert(plans.every(text=>text.includes('10')&&!text.includes('25')));
console.log('PASS ten-word native/shared vocabulary coverage in all 17 languages; 50/25-word saves, stable mastery, offsets, legacy access, checkpoints/claims, idempotence and 25-question reviews.');
