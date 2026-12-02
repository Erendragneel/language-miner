'use strict';

// Re-run the learning regressions against the Android-transformed assets, not
// the website copies. Fixtures use disposable in-memory storage and fake audio.
// No browser, player profile, network service, or paid API is contacted.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const project = path.resolve(__dirname, '..');
const source = require('./web-source.cjs').root;
const staged = path.join(project, 'generated/base-assets');
const out = path.join(project, 'artifacts/learning-quality-tests');
const suites = [
  'assisted-answer.test.cjs', 'n5-assessment.test.cjs',
  'listening-clues.test.cjs', 'answer-explanations.test.cjs',
  'save-status.test.cjs', 'language-quality.test.cjs',
  'vocabulary-portions.test.cjs', 'android-streak-widget.test.cjs'
];
const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
fs.mkdirSync(out, { recursive: true });
const results = [];
for (const suite of suites) {
  const original = path.join(source, 'tests', suite);
  let code = fs.readFileSync(original, 'utf8');
  if(suite==='android-streak-widget.test.cjs'){
    const binding="path.join(__dirname,'..','android-streak-widget.js')";
    assert.equal(code.split(binding).length,2,'Unambiguous bridge source binding');
    code=code.replace(binding,"path.join(process.env.LM_ANDROID_STAGED_SOURCE,'android-streak-widget.js')");
  }else{
    const rootBinding = /\broot\s*=\s*path\.resolve\(__dirname,\s*['"]\.\.['"]\)/g;
    assert.equal([...code.matchAll(rootBinding)].length, 1, `Unambiguous source binding: ${suite}`);
    code = code.replace(rootBinding, 'root = process.env.LM_ANDROID_STAGED_SOURCE');
  }
  // Review decisions are evidence outside the APK. Redirect only that subtree;
  // every tested runtime/data source still comes from the transformed staging.
  code=`(function(){const f=require('node:fs'),p=require('node:path'),original=f.readFileSync,from=p.resolve(process.env.LM_ANDROID_STAGED_SOURCE,'reviews')+p.sep,to=p.resolve(process.env.LM_ANDROID_REVIEWED_SOURCE,'reviews')+p.sep;f.readFileSync=function(file,...args){const target=typeof file==='string'?p.resolve(file):null;return original.call(this,target&&target.startsWith(from)?to+target.slice(from.length):file,...args);};})();\n`+code;
  if (suite === 'n5-assessment.test.cjs') {
    // Android deliberately has no service worker. The suite's two web-cache
    // assertions use the accompanying website worker; all question/bank/UI
    // sources and index integration still come from the staged Android assets.
    assert.equal(code.split("worker=read('sw.js')").length, 2);
    code = code.replace("worker=read('sw.js')", "worker=fs.readFileSync(process.env.LM_WEBSITE_WORKER,'utf8')");
  }
  const runner = path.join(out, suite);
  fs.writeFileSync(runner, code);
  const run = cp.spawnSync(process.execPath, [runner], {
    cwd: project, encoding: 'utf8', maxBuffer: 1024 * 1024,
    env: { ...process.env, LM_ANDROID_STAGED_SOURCE: staged, LM_WEBSITE_WORKER: path.join(source, 'sw.js'), LM_ANDROID_REVIEWED_SOURCE:source }
  });
  const log = (run.stdout || '') + (run.stderr || '');
  fs.writeFileSync(path.join(out, suite + '.log'), log);
  const result = { suite, exitCode: run.status, passed: run.status === 0,
    originalTestSha256: sha256(original), adaptedRunnerSha256: sha256(runner),
    log: path.relative(project, path.join(out, suite + '.log')).replaceAll('\\', '/') };
  results.push(result);
  console.log(`${result.passed ? 'PASS' : 'FAIL'}: Android-staged ${suite}`);
  if (!result.passed) console.error(log.slice(-6000));
}
const html = fs.readFileSync(path.join(staged, 'index.html'), 'utf8');
const gradle = fs.readFileSync(path.join(project, 'app/build.gradle'), 'utf8');
const report = { checkedAt: new Date().toISOString(), scope: 'Android-transformed learning runtime; isolated function/DOM/audio/storage fixtures',
  versionName: gradle.match(/versionName '([^']+)'/)[1],
  stagedIndexSha256: sha256(path.join(staged, 'index.html')),
  academyPackaged: html.includes('src="academy-assessment.js'),
  serviceWorkerOmitted: !html.includes('navigator.serviceWorker.register'),
  suites: results, pass: results.every(item => item.passed),
  realDeviceTested: false, realGooglePlayPurchaseTested: false };
fs.writeFileSync(path.join(project, 'artifacts/staged-learning-quality-tests.json'), JSON.stringify(report, null, 2) + '\n');
assert(report.academyPackaged && report.serviceWorkerOmitted, 'Android assessment/offline integration');
if (!report.pass) process.exitCode = 1;
