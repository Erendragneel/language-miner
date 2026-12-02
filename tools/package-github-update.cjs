'use strict';
// Build a complete source package from one immutable Git commit. Generated
// Android output and local machine files can never enter this Git-only archive.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const git=args=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024}).trim();
const arg=(name,fallback)=>{const index=process.argv.indexOf(name);return index<0?fallback:process.argv[index+1];};
async function hash(file){const digest=crypto.createHash('sha256');for await(const chunk of fs.createReadStream(file))digest.update(chunk);return digest.digest('hex');}
async function main(){
 const ref=arg('--ref','HEAD'),commit=git(['rev-parse',ref+'^{commit}']);
 assert(/^[a-f0-9]{40}$/.test(commit),'Expected one Git commit');
 assert.equal(git(['status','--porcelain']),'','Commit the package source before archiving');
 const html=git(['show',commit+':index.html']);
 const version=html.match(/name="language-miner-version" content="([^"]+)"/)?.[1];assert(/^\d+\.\d+\.\d+$/.test(version||''),'Version metadata is missing');
 const files=git(['ls-tree','-r','--name-only',commit]).split('\n');
 const forbidden=files.filter(file=>/(^|\/)(?:\.git|\.tools|\.gradle|node_modules|generated|artifacts|build)(\/|$)|(^|\/)\.env(?:\.|$)|(^|\/)(?:local|signing)\.properties$|\.(?:jks|keystore|apk|aab|apks)$/i.test(file));
 assert.deepEqual(forbidden,[],'Source package contains generated output or local-only files');
 const required=['index.html','game-6460.js','multilingual-preview.js','android-streak-widget.js','GITHUB-PACKAGE-UPDATE.md','android-release/README.md','android-release/gradlew','android-release/gradlew.bat','android-release/gradle/wrapper/gradle-wrapper.jar','android-release/scripts/stage-game.cjs','android-release/scripts/web-source.cjs','android-release/web/ANDROID-NOTICES.txt'];
 for(const name of ['PracticeStreakWidget','PracticeStreakCompactWidget','PracticeStreakLargeWidget','PracticeStreakModel','PracticeStreakLayoutModel','PracticeStreakArtwork'])required.push('android-release/app/src/main/java/io/github/erendragneel/languageminer/'+name+'.java');
 for(const pose of ['ready','secured','sleepy'])required.push('android-release/app/src/main/res/drawable-nodpi/widget_daily_golem_'+pose+'.png');
 for(const file of required)assert(files.includes(file),'Missing package source: '+file);
 const output=path.resolve(root,'outputs/github-package-v'+version);assert(path.relative(root,output).startsWith('outputs'+path.sep),'Output must stay under repository outputs');fs.mkdirSync(output,{recursive:true});
 const name='Language-Miner-v'+version+'-GitHub-Package.zip',archive=path.join(output,name),prefix='Language-Miner-v'+version+'/';
 const reportFile=path.join(output,'PACKAGE-CONTENTS.json');
 if(fs.existsSync(archive)){
  assert(fs.existsSync(reportFile),'An existing archive has no commit record; preserve it for inspection');
  const prior=JSON.parse(fs.readFileSync(reportFile,'utf8'));assert.equal(prior.commit,commit,'Existing package belongs to another commit; do not overwrite it');assert.equal(await hash(archive),prior.sha256,'Existing source package changed');
 }else cp.execFileSync('git',['archive','--format=zip','--prefix='+prefix,'--output='+archive,commit],{cwd:root,stdio:'inherit'});
 const bundled=path.resolve(path.dirname(process.execPath),'../../python',process.platform==='win32'?'python.exe':'bin/python3');
 const python=process.env.PYTHON||(fs.existsSync(bundled)?bundled:'python');
 const program='import sys,json,zipfile\np,prefix=sys.argv[1:]\nexpected=set(json.load(sys.stdin))\nwith zipfile.ZipFile(p) as z:\n names=[i.filename for i in z.infolist() if not i.is_dir()]\n assert len(names)==len(set(names)),"Duplicate package entries"\n assert all(n.startswith(prefix) for n in names),"Unexpected archive root"\n assert {n[len(prefix):] for n in names}==expected,"Archive file list differs from Git"\n assert z.testzip() is None,"ZIP content CRC failed"\n print(json.dumps({"files":len(names),"crcPassed":True}))\n';
 const verified=JSON.parse(cp.execFileSync(python,['-c',program,archive,prefix],{input:JSON.stringify(files),encoding:'utf8',timeout:300000,maxBuffer:1024*1024}));
 const sha256=await hash(archive),report={version,tag:'v'+version,commit,name,prefix,bytes:fs.statSync(archive).size,sha256,verifiedFiles:verified.files,crcPassed:verified.crcPassed,kind:'complete GitHub source package',includesNativeWidgetProject:true,companionAudioRepository:'https://github.com/Erendragneel/language-miner-audio',files};
 fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');fs.writeFileSync(path.join(output,'SHA256SUMS.txt'),sha256+'  '+name+'\n');
 console.log(JSON.stringify({passed:true,version,commit,archive,bytes:report.bytes,files:verified.files,sha256,report:reportFile}));
}
if(process.argv.includes('--help'))console.log('node tools/package-github-update.cjs [--ref HEAD]');else main().catch(error=>{console.error(error.message);process.exitCode=1;});
