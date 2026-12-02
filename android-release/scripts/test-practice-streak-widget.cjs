'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process'),os=require('node:os');
const project=path.resolve(__dirname,'..'),javaRoot=path.join(project,'app/src/main/java/io/github/erendragneel/languageminer');
const read=relative=>fs.readFileSync(path.join(project,relative),'utf8');
const manifest=read('app/src/main/AndroidManifest.xml'),provider=fs.readFileSync(path.join(javaRoot,'PracticeStreakWidget.java'),'utf8');
const model=fs.readFileSync(path.join(javaRoot,'PracticeStreakModel.java'),'utf8');
assert.match(model,/\(int\) Math\.floorMod\(today\.toEpochDay\(\), 5L\)/,'Calendar expression uses Android API24 long,long overload');
assert.doesNotMatch(model,/Math\.floorMod\(today\.toEpochDay\(\),\s*5\s*\)/,'Android API31 long,int overload must not reach minSdk26');
assert.match(manifest,/<receiver android:name="\.PracticeStreakWidget" android:exported="false"/);
assert.match(manifest,/android\.permission\.RECEIVE_BOOT_COMPLETED/);
assert.doesNotMatch(manifest,/SCHEDULE_EXACT_ALARM|USE_EXACT_ALARM|POST_NOTIFICATIONS/);
assert.match(provider,/MAX_SNAPSHOT_BYTES = 65536/);
assert.match(provider,/rawDates\.length\(\) > PracticeStreakModel\.MAX_DATES/);
assert.match(provider,/FLAG_IMMUTABLE/);
assert.match(provider,/alarms\.set\(AlarmManager\.RTC, nextDay, pending\)/);
assert.doesNotMatch(provider,/setExact\(|AlarmManager\.RTC_WAKEUP|putString\("(?:name|email|token)"/);
const main=read('app/src/main/java/io/github/erendragneel/languageminer/MainActivity.java');
assert.match(main,/@JavascriptInterface public void updatePracticeStreak\(String json\)/);
assert.match(main,/@JavascriptInterface public void clearPracticeStreak\(\)/);
const info=read('app/src/main/res/xml/practice_streak_widget_info.xml');
assert.match(info,/android:widgetCategory="home_screen"/);
assert.match(info,/android:updatePeriodMillis="1800000"/);
// The fixed 84dp illustration plus 24dp vertical padding needs at least 108dp.
for(const key of ['minHeight','minResizeHeight'])assert(Number(new RegExp('android:'+key+'="([0-9]+)dp"').exec(info)?.[1])>=108,'Widget height must fit illustration and padding');
console.log('Practice streak widget source contracts passed.');
if(process.argv.includes('--source-only'))process.exit(0);
const javaHome=process.env.JAVA_HOME;
const javac=javaHome?path.join(javaHome,'bin',process.platform==='win32'?'javac.exe':'javac'):'javac';
const java=javaHome?path.join(javaHome,'bin',process.platform==='win32'?'java.exe':'java'):'java';
const probe=cp.spawnSync(javac,['-version'],{encoding:'utf8'});
if(probe.error){console.error('Calendar model execution requires JDK 17+ (set JAVA_HOME). Source checks passed; native compilation was not performed.');process.exitCode=2;}
else {
 const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'lm-streak-model-'));
 try {
  cp.execFileSync(javac,['-d',temporary,path.join(javaRoot,'PracticeStreakModel.java'),path.join(javaRoot,'PracticeStreakLayoutModel.java'),path.join(__dirname,'tests/PracticeStreakModelTest.java'),path.join(__dirname,'tests/PracticeStreakLayoutModelTest.java')],{stdio:'inherit'});
  cp.execFileSync(java,['-cp',temporary,'io.github.erendragneel.languageminer.PracticeStreakModelTest'],{stdio:'inherit'});
  cp.execFileSync(java,['-cp',temporary,'io.github.erendragneel.languageminer.PracticeStreakLayoutModelTest'],{stdio:'inherit'});
 } finally {
  const temporaryRoot=path.resolve(os.tmpdir()),resolvedTemporary=path.resolve(temporary),relativeTemporary=path.relative(temporaryRoot,resolvedTemporary);
  assert(relativeTemporary&&!path.isAbsolute(relativeTemporary)&&!relativeTemporary.startsWith('..'+path.sep)&&relativeTemporary!=='..'&&path.basename(resolvedTemporary).startsWith('lm-streak-model-'),'Test cleanup must stay in its generated directory within os.tmpdir');
  fs.rmSync(resolvedTemporary,{recursive:true,force:true});
 }
}
