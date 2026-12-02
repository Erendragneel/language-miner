'use strict';
// Validate the actual distributed files against their portable provenance.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const project=path.resolve(__dirname,'..');
const json=relative=>JSON.parse(fs.readFileSync(path.join(project,relative),'utf8'));
function verify(relative,expected){
 assert(!path.isAbsolute(relative)&&!relative.split(/[\\/]/).includes('..'),'Portable asset path');
 const bytes=fs.readFileSync(path.join(project,relative));
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),expected,'Distributed asset changed: '+relative);
}
const widget=json('widget-art/generation-manifest.json');
assert.deepEqual(widget.poses.map(pose=>pose.pose).sort(),['ready','secured','sleepy']);
for(const pose of widget.poses)verify(pose.file,pose.sha256);
const illustrations=json('illustrations/manifest.json').records;
assert.deepEqual(illustrations.map(record=>record.id).sort((a,b)=>a-b),[601,918,956]);
for(const record of illustrations){
 assert(!Object.hasOwn(record,'originalBackup'),'Private backup locations are omitted');
 verify('illustrations/picture-assets/'+record.file,record.sha256);
 verify('illustrations/'+record.svg,record.svgSha256);
}
const promos=json('promo/provenance.json');assert.deepEqual(promos.map(promo=>promo.tier).sort(),[1,2,3]);
for(const promo of promos)for(const ext of ['jpg','mp4'])verify('promo/play-tier-'+promo.tier+'.'+ext,promo[ext+'Sha256']);
const source=require('./web-source.cjs');
assert.throws(()=>source.resolve('../outside'));
assert.throws(()=>source.resolve('/outside'));
assert(fs.existsSync(source.resolve('android-streak-widget.js')),'Shared native bridge is present');
console.log('PASS 3 widget poses, 3 authored illustration sources/outputs, 6 promo files, portable provenance and bounded web source paths.');
