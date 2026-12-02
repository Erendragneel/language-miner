'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process'),assert=require('node:assert/strict');
const project=path.resolve(__dirname,'..'),base=path.join(project,'generated/base-assets'),files=[];
function visit(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,item.name);if(item.isDirectory())visit(file);else if(file.endsWith('.js'))files.push(file);}}visit(base);
const results=[];for(const file of files){const run=cp.spawnSync(process.execPath,['--check',file],{encoding:'utf8'});assert.equal(run.status,0,path.relative(base,file)+': '+run.stderr);results.push({file:path.relative(base,file).replaceAll('\\','/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),passed:true});}
const gradle=fs.readFileSync(path.join(project,'app/build.gradle'),'utf8'),versionCode=Number(gradle.match(/versionCode (\d+)/)[1]),versionName=gradle.match(/versionName '([^']+)'/)[1];
fs.mkdirSync(path.join(project,'artifacts'),{recursive:true});fs.writeFileSync(path.join(project,'artifacts/runtime-syntax-play'+versionCode+'.json'),JSON.stringify({checkedAt:new Date().toISOString(),versionCode,versionName,passed:true,scripts:results.length,files:results},null,2)+'\n');console.log('Android-staged runtime syntax passed: '+results.length+' files.');
