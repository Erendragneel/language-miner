'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const illustrationDir=path.resolve(__dirname,'../illustrations');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function replacements(){const manifest=JSON.parse(fs.readFileSync(path.join(illustrationDir,'manifest.json'),'utf8'));if(manifest.records.length!==3)throw Error('Expected three reviewed Android replacements');return manifest.records;}
function updateMetadata(value,records,count={value:0}){
 if(!value||typeof value!=='object')return count;
 const replacement=records.find(r=>r.file===value.file);
 if(replacement){for(const key of ['alt','question','note'])value[key]=replacement[key];count.value++;}
 for(const child of Object.values(value))if(child&&typeof child==='object')updateMetadata(child,records,count);
 return count;
}
function transformCatalog(text,records=replacements()){
 const token='window.LanguageMinerPictureCatalog=',start=text.indexOf(token),end=text.lastIndexOf(';');
 if(start<0||end<start)throw Error('Picture catalog assignment changed');
 const data=JSON.parse(text.slice(start+token.length,end));const count=updateMetadata(data,records).value;
 if(count<9)throw Error('Expected primary/Japanese/meaning picture routes');
 return {text:text.slice(0,start+token.length)+JSON.stringify(data,null,2)+';'+text.slice(end+1),count};
}
function transformClarity(text,records=replacements()){
 const counts={};let next=text;
 for(const name of ['records','nativeCatalog','nativeOverrides']){
  const pattern=new RegExp('^const '+name+'=(.*);$','m');let found=false;
  next=next.replace(pattern,(_line,json)=>{found=true;const data=JSON.parse(json);counts[name]=updateMetadata(data,records).value;return 'const '+name+'='+JSON.stringify(data)+';';});
  if(!found)throw Error('Frozen picture-clarity declaration changed: '+name);
 }
 if(counts.records<3||counts.nativeCatalog<3)throw Error('Expected shared/native frozen picture records');
 return {text:next,counts};
}
function stage(base,media){
 const records=replacements();
 for(const record of records){const bytes=fs.readFileSync(path.join(illustrationDir,'picture-assets',record.file));if(sha(bytes)!==record.sha256)throw Error('Replacement picture hash changed');const target=path.join(media,'picture-assets',record.file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);}
 const catalog=path.join(base,'picture-catalog.js'),clarity=path.join(base,'picture-clarity.js');
 const c=transformCatalog(fs.readFileSync(catalog,'utf8'),records),p=transformClarity(fs.readFileSync(clarity,'utf8'),records);
 fs.writeFileSync(catalog,c.text);fs.writeFileSync(clarity,p.text);
 console.log('Android safe pictures:',records.length,'art files;',c.count,'catalog routes;',JSON.stringify(p.counts),'frozen clarity routes');
 return {replaced:records.map(r=>r.file),catalogRoutes:c.count,clarityRoutes:p.counts};
}
module.exports=Object.assign(stage,{replacements,transformCatalog,transformClarity,updateMetadata});
