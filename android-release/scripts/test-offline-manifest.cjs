// Source/configuration checks; the signed release's merged manifest is also inspected by bundle verification.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const gradle=fs.readFileSync(path.join(root,'app/build.gradle'),'utf8');
const read=name=>fs.readFileSync(path.join(root,'app/src',name,'AndroidManifest.xml'),'utf8');
const main=read('main'),offline=read('offline'),online=read('online');
const network=['android.permission.INTERNET','android.permission.ACCESS_NETWORK_STATE'];
function permissions(xml){
  assert.match(xml,/^\s*<\?xml[^>]*\?>\s*<manifest\b/);
  assert.match(xml,/xmlns:android="http:\/\/schemas.android.com\/apk\/res\/android"/);
  return [...xml.matchAll(/<uses-permission\b([^>]*)\/>/g)].map(([,attributes])=>{
    const name=/android:name="([^"]+)"/.exec(attributes)?.[1];assert.ok(name,'Every permission must have a name');
    const action=/tools:node="([^"]+)"/.exec(attributes)?.[1]||'merge';
    return {name,action};
  });
}
const mainPermissions=permissions(main),offlinePermissions=permissions(offline),onlinePermissions=permissions(online);
assert.match(offline,/xmlns:tools="http:\/\/schemas.android.com\/tools"/);
assert.deepEqual(offlinePermissions,network.map(name=>({name,action:'remove'})));
assert.deepEqual(onlinePermissions,[]);
assert.ok(!/<application\b|<activity\b/.test(offline+online),'Overlays must not change the app/activity configuration');
assert.ok(mainPermissions.some(p=>p.name==='com.android.vending.BILLING'&&p.action==='merge'));
const declaration="def verificationUrl = providers.gradleProperty('playVerificationUrl').getOrElse('')";
assert.equal(gradle.split(declaration).length-1,1,'Use exactly one verifier setting');
assert.ok(gradle.indexOf(declaration)<gradle.indexOf('android {'),'Verifier URL must be root-scoped');
assert.match(gradle,/sourceSets\.release\.manifest\.srcFile\(verificationUrl \? 'src\/online\/AndroidManifest\.xml' : 'src\/offline\/AndroidManifest\.xml'\)/);
assert.match(gradle,/buildConfigField 'String', 'PLAY_VERIFICATION_URL', '"' \+ verificationUrl \+ '"'/);
assert.match(gradle,/if \(verificationUrl && !\(verificationUrl ==~ \/https:/,'Endpoint validation remains required');
assert.equal(Number(gradle.match(/versionCode (\d+)/)?.[1]),20);
assert.equal(gradle.match(/versionName '([^']+)'/)?.[1],'6.4.311-play.20');
assert.match(gradle,/compileSdk 36/);assert.match(gradle,/minSdk 26/);assert.match(gradle,/targetSdk 36/);
// Apply the overlay operations to main and representative transitive declarations.
// This asserts removal semantics; Android's real merger is checked on the built artifact.
function merged(overlay){
  const result=new Set([...mainPermissions.map(p=>p.name),...network,'com.android.vending.BILLING']);
  for(const {name,action} of overlay)if(action==='remove')result.delete(name);else result.add(name);
  return result;
}
const free=merged(offlinePermissions),configured=merged(onlinePermissions);
for(const name of network){assert.ok(!free.has(name),'Free release removes '+name);assert.ok(configured.has(name),'Configured builds retain '+name);}
assert.ok(free.has('com.android.vending.BILLING')&&configured.has('com.android.vending.BILLING'),'Billing permission remains available');
console.log('Offline manifest configuration passed: default free release removes both network permissions; configured release retains ordinary permissions. Actual device traffic is not asserted.');
