'use strict';
// Production tutorial, native transform and Settings adapter in disposable fixtures.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const project=path.resolve(__dirname,'..'),source=require('./web-source.cjs').root;
fs.mkdirSync(path.join(project,'generated'),{recursive:true});fs.mkdirSync(path.join(project,'artifacts'),{recursive:true});
const adapter=require('./stage-play-tutorial.cjs'),temporary=fs.mkdtempSync(path.join(project,'generated/tutorial-test-'));
const languages=['en','es','ru','ja','ko','zh','it','fr','de','pt','vi','th','tr','id','pl','el','uk'];
let report;
try{
 for(const file of ['beginner-tutorial.js','beginner-tutorial-phrases.js','beginner-tutorial-locales.js'])fs.copyFileSync(path.join(source,file),path.join(temporary,file));
 fs.writeFileSync(path.join(temporary,'index.html'),'<html><body></body></html>');
 const result=adapter(temporary);assert.equal(result.languages,17);assert.equal(result.offlinePhrases,4);
 const context={window:{},document:{readyState:'loading',addEventListener(){}}};vm.createContext(context);
 for(const file of ['beginner-tutorial-locales.js','beginner-tutorial-phrases.js','beginner-tutorial.js'])vm.runInContext(fs.readFileSync(path.join(temporary,file),'utf8'),context,{filename:file});
 const api=context.window.LanguageMinerBeginnerTutorial,steps=api.steps(),ids=new Set(steps.map(step=>step.id));
 assert.equal(steps.length,69);assert.equal(ids.size,69);
 assert(!steps.some(step=>/^family-|^open-family$|^settings-install$/.test(step.id)));
 assert.equal(steps.find(step=>step.id==='open-account').expected,'#playProfileManager:not([hidden])');
 assert.equal(steps.find(step=>step.id==='account-menu').target,'#playClose');
 assert.equal(steps.find(step=>step.id==='open-progress').expected,'#featureCenterOverlay.open');
 assert.equal(steps.find(step=>step.id==='progress-menu').target,'#backFeatureCenterToMenu');
 assert.equal(steps.find(step=>step.id==='open-help').expected,'#completeGameGuide.open');
 assert(ids.has('settings-guide')&&ids.has('account-local-tools')&&ids.has('account-return-menu'));
 assert(fs.readFileSync(path.join(temporary,'index.html'),'utf8').includes('src="play-tutorial.js"'));
 const data={sessionAnswered:0,questionStats:{},kanaStats:{},v6:{}},courses={known:'en',learning:'ko',placements:{ko:{status:'tested'}}};
 assert.equal(api.model.requiredFor(data,courses),true,'Fresh local beginners must complete the native introduction');
 assert.equal(api.model.requiredFor({...data,sessionAnswered:1},courses),false,'Established players retain the activity exemption');
 assert.equal(api.model.requiredFor({...data,v6:{beginnerTutorial:{version:2,completed:true,exempt:false,visited:[],languageSelected:true}}},courses),false,'Imported web completion remains completed');
 const partial=api.model.normalizeRecord({version:2,step:72,completed:false,exempt:false,visited:steps.slice(0,5).map(step=>step.id).concat(['family-link','settings-install']),languageSelected:true});
 assert.equal(partial.step,5);assert(!partial.visited.includes('family-link'));assert.equal(partial.languageSelected,true);
 context.window.LanguageMinerPlayReviewer={active:()=>true};assert.equal(api.model.createRecord(data,courses).exempt,true,'The temporary review sample keeps immediate complimentary access');
 context.window.LanguageMinerPlayReviewer.active=()=>false;assert.equal(api.model.createRecord(data,courses).exempt,false);
 const demo={window:{LanguageMinerPlayReviewer:{active:()=>true}},document:{readyState:'loading',addEventListener(){}}};vm.createContext(demo);vm.runInContext(fs.readFileSync(path.join(temporary,'beginner-tutorial.js'),'utf8'),demo);
 assert.equal(demo.window.LanguageMinerBeginnerTutorial.steps().length,65,'Optional demo replay excludes unavailable normal-player backup controls');
 assert(!demo.window.LanguageMinerBeginnerTutorial.steps().some(step=>step.scene==='local-profile'));
 const packs=context.window.LanguageMinerBeginnerTutorialPhrases,guided=context.window.LanguageMinerGuidedTutorialLocales;
 assert.deepEqual(Object.keys(packs).sort(),languages.slice().sort());
 const instructions=[...new Set(steps.flatMap(step=>[step.title,step.body]))];
 for(const language of languages){
  for(const instruction of instructions)assert((guided[language]?.[instruction]||packs[language]?.[instruction])?.trim(),'Missing native tutorial translation '+language+': '+instruction);
  for(const instruction of adapter.sources)assert(packs[language][instruction]?.trim(),'Missing native instruction '+language);
  assert(packs[language]['Replay beginner tutorial']?.trim(),'Replay remains translated for '+language);
 }
 const nodes=[],calls=[];const node=()=>{const value={dataset:{},textContent:'',after(child){nodes.push(child);}};nodes.push(value);return value;};
 const guide=node();guide.id='v6SettingsGuide';
 const grid={querySelector:()=>nodes.find(value=>value.dataset.myProgress),closest:()=>({dataset:{category:'player'}}),append(value){if(!nodes.includes(value))nodes.push(value);}};
 const document={readyState:'complete',body:{},getElementById:id=>nodes.find(value=>value.id===id),createElement:()=>node(),querySelector:selector=>selector==='.game-menu-grid'?grid:selector==='[data-v6-close="settings"]'?{click:()=>calls.push('close-settings')}:null};
 const runtime={document,window:{LanguageMinerBeginnerTutorialPhrases:packs,LanguageMinerI18n:{getLocale:()=> 'es'},LanguageMinerBeginnerTutorial:{replay:()=>calls.push('replay')},closeGameMenu:()=>calls.push('close-menu'),openLanguageMinerMyProgress:()=>calls.push('progress'),addEventListener(){}},MutationObserver:class{observe(){}}};
 vm.createContext(runtime);vm.runInContext(fs.readFileSync(path.join(project,'web/play-tutorial.js'),'utf8'),runtime);
 const replay=document.getElementById('playSettingsTutorial'),progress=document.getElementById('playMyProgressEntry');
 assert(replay&&progress);assert.equal(replay.textContent,packs.es['Replay beginner tutorial']);
 replay.onclick();assert.deepEqual(calls,['close-settings','replay']);calls.length=0;
 progress.onclick();assert.deepEqual(calls,['close-menu','progress']);
 report={passed:true,steps:69,interfaceLanguages:17,instructionsPerLanguage:instructions.length,reviewerStorage:'unchanged RAM-only isolation; fresh demonstration is exempt',checks:['required new local player','existing practice exemption','imported completion','partial-record stable ID migration','native statistics route','real local-player tools without profile mutation','family/install requirements omitted','Settings handbook retained','Settings tutorial replay','translated native instructions','replay closes Settings before starting'],networkCalled:false};
 fs.writeFileSync(path.join(project,'artifacts/native-tutorial-transform-tests.json'),JSON.stringify({checkedUtc:new Date().toISOString(),...report},null,2)+'\n');console.log(JSON.stringify(report));
}finally{
 const safeRoot=path.resolve(project,'generated');assert(path.resolve(temporary).startsWith(safeRoot+path.sep)&&path.basename(temporary).startsWith('tutorial-test-'));fs.rmSync(temporary,{recursive:true,force:true});
}
