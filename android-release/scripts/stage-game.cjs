const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const project=path.resolve(__dirname,'..'),source=require('./web-source.cjs').root;
const base=path.join(project,'generated/base-assets'),media=path.join(project,'learningmedia/src/main/assets');
const codeOnly=process.argv.includes('--code-only');
fs.mkdirSync(path.join(project,'artifacts'),{recursive:true});
if(codeOnly&&!fs.existsSync(media))throw Error('Run a complete stage once before --code-only; the offline media pack is missing.');
if(!codeOnly)for(const folder of ['audio/voices','audio/stories'])if(!fs.existsSync(path.join(source,folder)))throw Error('Offline recordings are missing: copy '+folder+' from the language-miner-audio repository into the web source before staging.');
// Current release excludes the retired supplied-pose image family; originals are kept privately.
const originalArtExcludedFiles=new Set(["player-lesson-pose-v1.png","daily-golem-hands-v1.webp","pose-wardrobe/holiday-holiday-explorer.png","pose-wardrobe/holiday-new-year.png","pose-wardrobe/holiday-summer-matsuri.png","pose-wardrobe/holiday-winter-academy.png","pose-wardrobe/jacket-academy.png","pose-wardrobe/jacket-explorer.png","pose-wardrobe/jacket-haori.png","pose-wardrobe/shoes-geta.png","pose-wardrobe/shoes-sneakers.png","reward-animation/base.webp","reward-animation/heads-1.webp","reward-animation/heads-2.webp","reward-animation/holiday-holiday-explorer.webp","reward-animation/holiday-new-year.webp","reward-animation/holiday-summer-matsuri.webp","reward-animation/holiday-winter-academy.webp","reward-animation/jacket-academy.webp","reward-animation/jacket-explorer.webp","reward-animation/jacket-haori.webp","reward-animation/shoes-geta.webp","reward-animation/shoes-sneakers.webp","golem-3d-v1/miner.glb","golem-3d-v2/miner.glb"]);
function excludedArt(relative){return originalArtExcludedFiles.has(relative);}

// Package only pronunciation clips referenced by the current game. Superseded
// website recordings remain on disk and are never deleted by Android staging.
const pronunciationFiles=new Set(),omittedPronunciationFiles=[];
if(!codeOnly){
 const context={window:{}};vm.createContext(context);
 const pronunciationScripts=['pronunciation-pack.js','picture-pronunciation.js','audio-form-corrections.js'];
 // A validated supplemental alias module is installed only after its entire paid
 // batch passes. Match the index load order so the allowlist includes new clips.
 if(fs.existsSync(path.join(source,'current-form-pronunciation.js')))pronunciationScripts.splice(0,pronunciationScripts.length,
  'n5-vocabulary-1000.js','multilingual-course-data.js','travel-phrases-200.js',
  'pronunciation-pack.js','picture-pronunciation.js','vocabulary-safety.js','vocabulary-sense-fixes.js',
  'wording-resolutions.js','audio-form-corrections.js','current-form-pronunciation.js');
 for(const file of pronunciationScripts)vm.runInContext(fs.readFileSync(path.join(source,file),'utf8'),context,{filename:file});
 const languages=context.window.LANGUAGE_MINER_PRONUNCIATION_PACK?.languages;
 if(!languages)throw Error('Current pronunciation alias manifest is unavailable');
 for(const pack of Object.values(languages))for(const voice of pack.voices)for(const id of new Set(Object.values(pack.aliases)))pronunciationFiles.add(`audio/voices/${voice.id}/${id}.mp3`);
}
// Only these two generated directories may be replaced; never touch source saves/assets.
for(const dir of codeOnly?[base]:[base,media]) {if(!dir.startsWith(project+path.sep))throw Error('Unsafe staging path');fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});}
// Android's action scene already uses the original rig directly. Website-only
// compatibility shims for the retired atlas are intentionally not installed.
const omit=new Set(['daily-golem-cel-heads.js','daily-golem-cel-wardrobe.js','sw.js','update-guardian.js','cloud-auth.js','auth-utilities.js','legal-compliance.js','patreon-config.js','patreon-linking.js','patreon-previews.js','patreon-heart-videos.js','patreon-copy-localization.js','patreon-reel-locales.js','parent-teacher-center.js','parent-teacher-localization.js','owner-admin-controls.js','preview.html','privacy.html','terms.html']);
const allowed=/\.(js|css|json|dat|png|jpg|webp|svg|webmanifest|txt|html)$/i;
function copy(from,to){fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to);}
function tree(from,to){for(const item of fs.readdirSync(from,{withFileTypes:true})){if(item.name.startsWith('.'))continue;const a=path.join(from,item.name),b=path.join(to,item.name);if(item.isDirectory())tree(a,b);else if(/\.(mp3|ogg|wav|webp|png|jpg|svg|json|txt|md|glb|js)$/i.test(item.name)){const relative=path.relative(source,a).split(path.sep).join('/');if(excludedArt(relative))continue;if(relative.startsWith('audio/voices/')&&relative.endsWith('.mp3')&&!pronunciationFiles.has(relative)){omittedPronunciationFiles.push(relative);continue;}copy(a,item.name.endsWith('.js')?path.join(base,path.relative(media,b)):b);}}}
for(const item of fs.readdirSync(source,{withFileTypes:true})) {
 if(!item.isFile()||!allowed.test(item.name)||omit.has(item.name)||excludedArt(item.name)||/^(generate-|patreon-tier-|share-qr-|legal-.*preview|privacy-.*preview)/.test(item.name))continue;
 copy(path.join(source,item.name),path.join(/\.(png|jpg|webp|dat)$/i.test(item.name)?media:base,item.name));
}
// License text is part of the offline writing data, including nested notices.
for(const relative of ['WRITING-DATA-LICENSE.md','writing-licenses/ARPHICPL.txt','writing-licenses/MakeMeAHanzi-COPYING.txt'])copy(path.join(source,relative),path.join(base,relative));
if(!codeOnly)for(const folder of ['audio','picture-assets','pose-wardrobe','menu-wallpapers','golem-3d-v1','golem-3d-v2']){console.log('Staging',folder);tree(path.join(source,folder),path.join(media,folder));}
if(!codeOnly){
 const missing=[...pronunciationFiles].filter(file=>!fs.existsSync(path.join(media,...file.split('/'))));
 fs.writeFileSync(path.join(project,'generated/pronunciation-staging-report.json'),JSON.stringify({generatedAt:new Date().toISOString(),scope:'Current Android pronunciation aliases',currentReferencedFiles:pronunciationFiles.size,stagedReferencedFiles:pronunciationFiles.size-missing.length,omittedSupersededFiles:omittedPronunciationFiles.length,omittedFiles:omittedPronunciationFiles,missingFiles:missing,websiteSourceDeleted:false,paidAzureReplacementVerified:false,nativePronunciationCertified:false},null,2)+'\n');
 if(missing.length)throw Error(`Android pronunciation staging is missing ${missing.length} current recordings`);
 console.log('Pronunciation:',pronunciationFiles.size,'current clips;',omittedPronunciationFiles.length,'superseded source clips omitted');
}
// Keep runtime modules out of Play Asset Delivery even in incremental staging.
for(const folder of ['golem-3d-v1','golem-3d-v2'])for(const file of fs.readdirSync(path.join(source,folder)).filter(f=>f.endsWith('.js'))){copy(path.join(source,folder,file),path.join(base,folder,file));const old=path.join(media,folder,file);if(fs.existsSync(old))fs.unlinkSync(old);}
function transform(file,fn){const name=path.join(base,file);fs.writeFileSync(name,fn(fs.readFileSync(name,'utf8')));}
function replaceRequired(text,from,to){if(!text.includes(from))throw Error('Source changed; review Android transform: '+from.slice(0,100));return text.replace(from,to);}
transform('index.html',html=>{
 html=html.replace(/<script\b[^>]*src="([^"?]+)[^"]*"[^>]*><\/script>/g,(tag,file)=>omit.has(file)?'':tag);
 html=html.replace(/<script>if\("serviceWorker" in navigator\)[\s\S]*?<\/script>/,'');
 html=html.replace('<head>','<head>\n<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; connect-src \'self\' blob:; object-src \'none\'; frame-src \'none\'; base-uri \'self\'; form-action \'none\'">\n<script src="play-reviewer.js"></script>\n<script src="play-bootstrap.js"></script>');
 html=html.replace('</head>','<link rel="stylesheet" href="play.css"></head>');
 return html.replace('</body>','<script src="save-codec.js" defer></script><script src="play-runtime.js" defer></script></body>');
});
transform('game-6460.js',text=>{
 text=replaceRequired(text,'initializeUnifiedAuth();','/* Offline profiles are initialized by play-runtime.js. */');
 text=text.replaceAll('Account & Support','Players & backups').replaceAll('Backup, privacy, and supporter membership','Local players, save backups, and privacy');
 text=replaceRequired(text,"if(tab==='statistics'){closeFeatureCenter();window.openLanguageMinerMyProgress?.();return;}",'');
 text=replaceRequired(text,'window.openLanguageMinerStats=()=>window.openLanguageMinerMyProgress?.();',"window.openLanguageMinerStats=()=>openFeatureCenter('statistics');");
 // Route the existing Account page to the same local profile manager.
 const start=text.indexOf('  function renderAccount(){'),end=text.indexOf('  function renderFeatureCenter(',start);
 if(start<0||end<0)throw Error('Account renderer not found');
 text=text.slice(0,start)+`  function renderAccount(){return '<div class="feature-section"><h3>Progress on this device</h3><p>Keep a backup before changing devices or uninstalling. Importing creates a separate profile.</p><button onclick="LanguageMinerPlay.open()">Profiles, backups &amp; privacy</button></div>'; }\n`+text.slice(end);
 return text;
});
transform('v6.js',text=>replaceRequired(text,'function supporterTier(){ensureV6();','function supporterTier(){return window.LanguageMinerPlayAccess?.tier()||0; ensureV6();').replaceAll('Help & Community','Game Guide').replaceAll('Guide, sharing, feedback, and Discord','Learning, controls, rewards, and local backups'));
transform('adventure.js',text=>text.replaceAll('Account & Support','Players & backups'));
transform('game-guide.js',text=>replaceRequired(text,'const GUIDE_PHRASES=', `
// Online service topics do not apply to the offline Android edition.
const controls=TOPICS.find(topic=>topic.id==='main-controls');
controls.steps[0]='The top bar contains Change Language, your player identity, My Progress, and the Practice Calendar. Use Players & backups to switch players.';
const menu=TOPICS.find(topic=>topic.id==='menu-map');
menu.steps[2]='Player contains Stats, Settings, Players & backups, and Game Guide.';
for(let i=TOPICS.length-1;i>=0;i--)if(/Patreon|cloud|sign in|account|Parent\\/Teacher|Discord|subscription|membership|install app/i.test(JSON.stringify(TOPICS[i])))TOPICS.splice(i,1);
TOPICS.push({id:'local-backups',category:'help',icon:'💾',title:'Players and backups',summary:'Keep your progress on this device and transfer a backup.',path:'Menu → Player → Players & backups',steps:['Choose a nickname to create a player.','Import a web-game JSON backup to create a separate player without overwriting other saves.','Export a backup before changing devices or uninstalling.'],note:'Progress stays on this device. The Android edition does not sync with the web game.',actions:[['account','Players & backups']]});
TEXT.searchPlaceholder='Search controls, review, rewards, or settings…';
TEXT.complete='Guide complete. Reopen it with your study guide.';
for(const topic of TOPICS){
 for(const key of ['path','note'])topic[key]=topic[key].replaceAll('Help & Community','Game Guide').replaceAll(' → Game Guide → Game Guide',' → Game Guide');
}
TOPICS.push({id:'offline-settings',category:'help',icon:'⚙️',title:'Settings and accessibility',summary:'Adjust reading, sound, text size, and display.',path:'Menu → Player → Settings',steps:['Use high contrast or larger text for comfortable reading.','Adjust music, sound effects, and reading support.','Export a backup from Players & backups before resetting progress.'],note:'Settings are stored on this device.',actions:[['settings','Open Settings']]});
TOPICS.push({id:'offline-collection',category:'collection',icon:'🎒',title:'Shop, companions, and settlement',summary:'Use earned Nuggets and meet the displayed level requirements.',path:'Menu → Gear → Shop · Expedition Hub → Settlement',steps:['Choose an item in the Shop and check its price and unlock requirement.','Companions and settlement upgrades use earned currency and gameplay progress.','Claim included study games from the Arcade section of the Shop.'],note:'Check your current Nuggets before buying an upgrade.',actions:[['shop','Open Shop'],['companions','Open Companions'],['settlement','Open Settlement'],['arcade','Open Study Arcade']]});
const GUIDE_PHRASES=`));
require('./stage-play-commerce.cjs')(base,media,source,source);
if(fs.existsSync(path.join(__dirname,'stage-play-tutorial.cjs')))require('./stage-play-tutorial.cjs')(base);
// Reviewer saves and safety snapshots are RAM-only, so their status must not imply persistence.
transform('game-6460.js',text=>text.replaceAll("'Progress saved on this device.'","(window.LanguageMinerPlayReviewer?.active()?'Temporary demo progress only; discarded on reload.':'Progress saved on this device.')"));
transform('v6.js',text=>text.replaceAll("'A safety snapshot is available on this device.'","(window.LanguageMinerPlayReviewer?.active()?'Temporary demo snapshot; discarded on reload.':'A safety snapshot is available on this device.')"));
transform('multilingual-preview.js',text=>text.replaceAll("'Course progress saved on this device.'","(window.LanguageMinerPlayReviewer?.active()?'Temporary demo course progress; discarded on reload.':'Course progress saved on this device.')"));
for(const item of fs.readdirSync(path.join(project,'web')))copy(path.join(project,'web',item),path.join(base,item));
fs.appendFileSync(path.join(base,'THIRD-PARTY-NOTICES.txt'),'\n\nANDROID EDITION: AndroidX, Kotlin, and related native dependency notices and the Apache 2.0 license are in ANDROID-NOTICES.txt.\n');
copy(path.join(source,'language-miner-icon-maskable-512.png'),path.join(project,'app/src/main/res/drawable-nodpi/ic_launcher_foreground.png'));
const adaptive=path.join(project,'app/src/main/res/mipmap-anydpi/ic_launcher.xml');fs.mkdirSync(path.dirname(adaptive),{recursive:true});fs.writeFileSync(adaptive,'<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@android:color/black"/><foreground android:drawable="@drawable/ic_launcher_foreground"/><monochrome android:drawable="@drawable/ic_launcher_monochrome"/></adaptive-icon>');
// Incremental staging retains media: remove only the exact documented excluded paths.
for(const relative of originalArtExcludedFiles)for(const dir of [base,media]){const target=path.resolve(dir,...relative.split('/'));if(!target.startsWith(path.resolve(dir)+path.sep))throw Error('Unsafe art exclusion');if(fs.existsSync(target)&&fs.statSync(target).isFile())fs.unlinkSync(target);}
// Same lesson IDs/forms/audio; Android-only neutral art replaces three sensitive scenes.
require('./stage-safe-pictures.cjs')(base,media);
const inventory=[];
function scan(dir,prefix){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name),relative=prefix+entry.name;if(entry.isDirectory())scan(file,relative+'/');else inventory.push({path:relative,bytes:fs.statSync(file).size});}}
scan(base,'base/');scan(media,'learningmedia/');
fs.writeFileSync(path.join(project,'generated/asset-inventory.json'),JSON.stringify(inventory,null,2));
for(const prefix of ['base/','learningmedia/']){const files=inventory.filter(x=>x.path.startsWith(prefix));console.log(prefix,files.length,'files',Math.round(files.reduce((a,x)=>a+x.bytes,0)/1048576)+' MiB');}
