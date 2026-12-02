'use strict';
// This project is a subdirectory of the game checkout. An explicit source root
// supports relocated checkouts without depending on machine-specific receipts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.LM_ANDROID_WEB_SOURCE||path.join(__dirname,'../..'));
assert(fs.existsSync(path.join(root,'index.html')),'Web source is missing: place android-release in the game checkout, or set LM_ANDROID_WEB_SOURCE.');
function resolve(relative){
 assert(typeof relative==='string'&&!path.isAbsolute(relative)&&!relative.split(/[\\/]/).some(part=>!part||part==='.'||part==='..'),'Unsafe web source path');
 const file=path.resolve(root,relative),within=path.relative(root,file);
 assert(within&&!path.isAbsolute(within)&&within!=='..'&&!within.startsWith('..'+path.sep),'Web source path escapes the checkout');
 return file;
}
module.exports={root,resolve};
