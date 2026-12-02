'use strict';
// Fail before a release build when staged HTML references an absent dependency.
// Read the same two asset roots that Android packages; never contact the network.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function check(project=path.resolve(__dirname,'..')){
 const inventory=JSON.parse(fs.readFileSync(path.join(project,'generated/asset-inventory.json'),'utf8'));
 const files=new Map(inventory.map(row=>[row.path.replace(/^(base|learningmedia)\//,''),row.path]));
 const html=fs.readFileSync(path.join(project,'generated/base-assets/index.html'),'utf8'),checked=[];
 for(const match of html.matchAll(/(?:src|href)="([^"?#]+)(?:[?#][^"]*)?"/g)){
  const file=match[1];if(/^(https?:|data:|#)/.test(file))continue;
  const item=files.get(file);assert(item,'Missing HTML dependency: '+file);
  const disk=path.join(project,item.startsWith('base/')?'generated/base-assets/'+item.slice(5):'learningmedia/src/main/assets/'+item.slice(14));
  assert(fs.existsSync(disk)&&fs.statSync(disk).isFile(),'Missing staged dependency bytes: '+file);checked.push(file);
 }
 return {passed:true,dependencies:checked.length,networkCalled:false};
}
if(require.main===module){try{console.log('Staged HTML dependency check passed: '+check().dependencies+' references.');}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={check};
