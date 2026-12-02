'use strict';
// Static Android resource/Java-expression checks. This does not compile or run
// Android views. Python's standard-library XML parser validates the real XML.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),vm=require('node:vm'),crypto=require('node:crypto'),zlib=require('node:zlib');
const project=path.resolve(__dirname,'..'),res=path.join(project,'app/src/main/res'),javaRoot=path.join(project,'app/src/main/java/io/github/erendragneel/languageminer');
const read=file=>fs.readFileSync(file,'utf8');
const java=name=>read(path.join(javaRoot,name+'.java'));
const ns='{http://schemas.android.com/apk/res/android}',attr=(node,name)=>node.attrs[ns+name];
function descendants(node){return [node,...node.children.flatMap(descendants)];}
function parseXml(files){
 const program='import sys,json,xml.etree.ElementTree as E\ndef convert(n): return {"tag":n.tag,"attrs":n.attrib,"text":n.text or "","children":[convert(c) for c in n]}\nprint(json.dumps({p:convert(E.parse(p).getroot()) for p in json.load(sys.stdin)}))';
 const bundled=path.resolve(path.dirname(process.execPath),'../../python',process.platform==='win32'?'python.exe':'bin/python3');
 const python=process.env.PYTHON||(fs.existsSync(bundled)?bundled:'python');
 return JSON.parse(cp.execFileSync(python,['-c',program],{input:JSON.stringify(files),encoding:'utf8',maxBuffer:8*1024*1024}));
}
function body(source,signature){
 const start=source.indexOf(signature);assert(start>=0,'Production method exists: '+signature);
 const open=source.indexOf('{',start);let depth=1,index=open+1;
 for(;index<source.length&&depth;index++){if(source[index]==='{')depth++;if(source[index]==='}')depth--;}
 assert.equal(depth,0,'Balanced production method: '+signature);return source.slice(open+1,index-1);
}
function withoutComments(text){return text.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\r\n]*/g,'');}
function webpInfo(buffer){
 assert.equal(buffer.toString('ascii',0,4),'RIFF');assert.equal(buffer.toString('ascii',8,12),'WEBP');
 assert.equal(buffer.readUInt32LE(4)+8,buffer.length,'Complete WebP RIFF container');
 for(let offset=12;offset+8<=buffer.length;){
  const type=buffer.toString('ascii',offset,offset+4),length=buffer.readUInt32LE(offset+4),data=buffer.subarray(offset+8,offset+8+length);
  assert.equal(data.length,length,'Complete WebP chunk');
  if(type==='VP8X')return {width:1+data.readUIntLE(4,3),height:1+data.readUIntLE(7,3),alpha:!!(data[0]&16)};
  if(type==='VP8L'){assert.equal(data[0],47);const bits=data.readUInt32LE(1);return {width:1+(bits&16383),height:1+((bits>>>14)&16383),alpha:!!(bits&0x10000000)};}
  if(type==='VP8 ')return {width:data.readUInt16LE(6)&16383,height:data.readUInt16LE(8)&16383,alpha:false};
  offset+=8+length+(length&1);
 }
 throw Error('WebP dimensions unavailable');
}
function pngInfo(buffer){
 assert(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'PNG signature');
 const idat=[];let width=0,height=0;
 for(let offset=8;offset+12<=buffer.length;){
  const length=buffer.readUInt32BE(offset),type=buffer.toString('ascii',offset+4,offset+8),data=buffer.subarray(offset+8,offset+8+length);assert.equal(data.length,length,'Complete PNG chunk');
  if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);assert.equal(data[8],8,'Production poses use 8-bit channels');assert.equal(data[9],6,'Production poses have real RGBA channels');assert.equal(data[12],0,'Non-interlaced production PNG');}
  if(type==='IDAT')idat.push(data);if(type==='IEND')break;offset+=12+length;
 }
 assert(width>=128&&height>=128&&width<=4096&&height<=4096,'Bounded production pose size');
 const stride=width*4,raw=zlib.inflateSync(Buffer.concat(idat),{maxOutputLength:(stride+1)*height});assert.equal(raw.length,(stride+1)*height,'Decoded PNG scanline size');
 const rgba=Buffer.alloc(stride*height),paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<height;y++){
  const filter=raw[y*(stride+1)];assert(filter<=4,'Known PNG filter');
  for(let x=0;x<stride;x++){
   const position=y*stride+x,left=x>=4?rgba[position-4]:0,up=y?rgba[position-stride]:0,upperLeft=y&&x>=4?rgba[position-stride-4]:0;
   const predictor=filter===1?left:filter===2?up:filter===3?Math.floor((left+up)/2):filter===4?paeth(left,up,upperLeft):0;
   rgba[position]=(raw[y*(stride+1)+x+1]+predictor)&255;
  }
 }
 let nonzero=0,transparent=0,minX=width,minY=height,maxX=-1,maxY=-1,borderMaxAlpha=0;const alpha=Buffer.alloc(width*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const value=rgba[(y*width+x)*4+3];alpha[y*width+x]=value;if(value===0)transparent++;
  if(x===0||y===0||x===width-1||y===height-1)borderMaxAlpha=Math.max(borderMaxAlpha,value);
  if(value>8){nonzero++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
 }
 return {width,height,nonzero,transparent,borderMaxAlpha,bounds:[minX,minY,maxX,maxY],pixelHash:crypto.createHash('sha256').update(rgba).digest('hex'),silhouetteHash:crypto.createHash('sha256').update(alpha).digest('hex')};
}
const specs=[
 {kind:'COMPACT',provider:'PracticeStreakCompactWidget',info:'practice_streak_widget_compact_info',layout:'practice_streak_widget_compact',cells:[2,2]},
 {kind:'WIDE',provider:'PracticeStreakWidget',info:'practice_streak_widget_info',layout:'practice_streak_widget',cells:[4,2]},
 {kind:'LARGE',provider:'PracticeStreakLargeWidget',info:'practice_streak_widget_large_info',layout:'practice_streak_widget_large',cells:[4,3]},
];
const manifestFile=path.join(project,'app/src/main/AndroidManifest.xml');
const xmlFiles=[manifestFile,...specs.flatMap(spec=>[path.join(res,'xml',spec.info+'.xml'),path.join(res,'layout',spec.layout+'.xml')]),path.join(res,'values/streak_widget_strings.xml')];
const documents=parseXml(xmlFiles),manifest=documents[manifestFile];
const stringValues=documents[path.join(res,'values/streak_widget_strings.xml')].children;
const hasString=name=>stringValues.some(node=>node.tag==='string'&&node.attrs.name===name);
function resourceExists(kind,name){
 if(kind==='string')return hasString(name);
 if(kind==='plurals')return stringValues.some(node=>node.tag==='plurals'&&node.attrs.name===name);
 return fs.readdirSync(res,{withFileTypes:true}).filter(item=>item.isDirectory()&&(item.name===kind||item.name.startsWith(kind+'-'))).some(item=>fs.readdirSync(path.join(res,item.name)).some(file=>file.replace(/\.[^.]+$/,'')===name));
}
const receivers=descendants(manifest).filter(node=>node.tag==='receiver'&&/^\.PracticeStreak(?:Compact|Large)?Widget$/.test(attr(node,'name')||''));
assert.equal(receivers.length,3,'All three shapes appear in the native widget picker');
const labels=new Set(),layoutByKind={};
for(const spec of specs){
 const receiver=receivers.find(node=>attr(node,'name')==='.'+spec.provider);assert(receiver,'Manifest receiver for '+spec.kind);
 assert.equal(attr(receiver,'exported'),'false','Widget data receiver stays private');
 const metadata=receiver.children.find(node=>node.tag==='meta-data'&&attr(node,'name')==='android.appwidget.provider');
 assert.equal(attr(metadata,'resource'),'@xml/'+spec.info,'Provider has its own picker metadata');
 const label=attr(receiver,'label');assert(label&&label.startsWith('@string/'));assert(resourceExists('string',label.slice(8)));labels.add(stringValues.find(node=>node.attrs.name===label.slice(8)).text.trim());
 const info=documents[path.join(res,'xml',spec.info+'.xml')];assert.equal(info.tag,'appwidget-provider');
 assert.deepEqual(['targetCellWidth','targetCellHeight'].map(key=>Number(attr(info,key))),spec.cells,spec.kind+' picker cell dimensions');
 assert.equal(attr(info,'initialLayout'),'@layout/'+spec.layout,'Picker and runtime shape match');
 assert.equal(attr(info,'previewLayout'),'@layout/'+spec.layout,'Picker preview uses the real shape');
 assert.equal(attr(info,'widgetCategory'),'home_screen');assert.equal(attr(info,'resizeMode'),'horizontal|vertical');
 assert.equal(attr(info,'updatePeriodMillis'),'1800000');
 assert(resourceExists('string',(attr(info,'description')||'').replace('@string/','')),'Picker description resolves');
 for(const key of ['minWidth','minHeight','minResizeWidth','minResizeHeight'])assert(/^\d+dp$/.test(attr(info,key)),spec.kind+' exposes a bounded '+key);
 const layout=documents[path.join(res,'layout',spec.layout+'.xml')],nodes=descendants(layout);layoutByKind[spec.kind]={layout,nodes,info};
 for(const id of ['root','label','count','message','mascot'])assert.equal(nodes.filter(node=>attr(node,'id')==='@+id/streak_widget_'+id).length,1,spec.kind+' has the real '+id+' view');
 for(const node of nodes){
  assert(['LinearLayout','FrameLayout','RelativeLayout','TextView','ImageView','Space'].includes(node.tag),'Only RemoteViews-compatible elements in '+spec.kind+': '+node.tag);
  for(const value of Object.values(node.attrs)){
   const resource=/^@(drawable|string)\/([a-z0-9_]+)$/.exec(value);if(resource)assert(resourceExists(resource[1],resource[2]),'Existing resource '+value);
  }
 }
 const mascot=nodes.find(node=>attr(node,'id')==='@+id/streak_widget_mascot');assert.equal(attr(mascot,'scaleType'),'fitCenter','Detailed Golem aspect ratio is preserved');
 assert.equal(attr(mascot,'src'),'@drawable/widget_daily_golem_ready','Every picker shape shows the approved Daily Mini Golem');
 for(const id of ['count','message']){const node=nodes.find(node=>attr(node,'id')==='@+id/streak_widget_'+id);assert(Number(attr(node,'maxLines'))>=1,spec.kind+' bounds '+id+' text');assert.equal(attr(node,'ellipsize'),'end');}
 // A fixed mascot must fit even at the provider's minimum resize height.
 const imageHeight=/^(\d+)dp$/.exec(attr(mascot,'layout_height')||'');
 if(imageHeight&&Number(imageHeight[1])>0){
  const padding=Number(/^(\d+)dp$/.exec(attr(layout,'padding')||'')?.[1]||0),minHeight=Number(attr(info,'minResizeHeight').slice(0,-2));
  assert(Number(imageHeight[1])+padding*2<=minHeight,spec.kind+' fixed illustration fits minimum height');
 }else assert(Number(attr(mascot,'layout_weight'))>0||attr(mascot,'layout_height')==='match_parent','Flexible mascot can shrink with its widget');
 console.log('PASS '+spec.kind+' manifest, picker, layout and resource contracts');
}
assert.equal(labels.size,3,'Picker entries have distinct names');

// Evaluate only the production Java model's simple numeric predicates. This
// exercises its actual branch conditions without pretending to run a JVM.
const layoutSource=withoutComments(java('PracticeStreakLayoutModel'));
const selector=body(layoutSource,'select('),branches=[];
const parameters=/select\(int\s+(\w+),\s*int\s+(\w+)\)/.exec(layoutSource);assert(parameters,'Two integer dimension arguments');
let rest=selector.trim();
while(rest.startsWith('if')){
 const open=rest.indexOf('(');let depth=1,index=open+1;for(;index<rest.length&&depth;index++){if(rest[index]==='(')depth++;if(rest[index]===')')depth--;}
 const predicate=rest.slice(open+1,index-1),tail=rest.slice(index).trimStart(),branch=/^(?:\{\s*)?return\s+(?:[A-Za-z]+\.)?(COMPACT|WIDE|LARGE)\s*;\s*\}?/.exec(tail);
 assert(branch,'Simple pure Java selector branch');
 assert(/^[\s\d.()&|<>=!+*%a-zA-Z-]+$/.test(predicate)&&!predicate.includes('/'),'Selector predicate remains numeric and division-free');
 assert([...predicate.matchAll(/[a-zA-Z_][a-zA-Z_0-9]*/g)].every(match=>parameters.slice(1).includes(match[0])),'Selector only reads dimensions');
 branches.push({predicate,kind:branch[1]});rest=tail.slice(branch[0].length).trimStart();
}
const fallback=/^return\s+(?:[A-Za-z]+\.)?(COMPACT|WIDE|LARGE)\s*;\s*$/.exec(rest);assert(fallback,'Selector has a total fallback');
function select(width,height){const dimensions={[parameters[1]]:width,[parameters[2]]:height};return branches.find(branch=>vm.runInNewContext('('+branch.predicate+')',dimensions,{timeout:100}))?.kind||fallback[1];}
for(const [width,height,expected] of [[110,110,'COMPACT'],[100,100,'COMPACT'],[200,200,'COMPACT'],[240,100,'WIDE'],[180,90,'WIDE'],[400,160,'WIDE'],[240,180,'LARGE'],[230,170,'LARGE'],[360,360,'LARGE'],[229,170,'COMPACT'],[240,169,'WIDE'],[0,0,'COMPACT']])assert.equal(select(width,height),expected,'Production resize predicate at '+width+'×'+height);
for(const spec of specs){const info=layoutByKind[spec.kind].info;assert.equal(select(Number(attr(info,'minWidth').slice(0,-2)),Number(attr(info,'minHeight').slice(0,-2))),spec.kind,spec.kind+' default dimensions select its own layout');}
console.log('PASS actual selector predicates across square, rectangle, large and resize boundaries');

const provider=java('PracticeStreakWidget'),refresh=body(provider,'static void refreshAll('),disabled=body(provider,'void onDisabled('),render=body(provider,'static void render(');
for(const spec of specs)assert(refresh.includes(spec.provider+'.class')||provider.includes(spec.provider+'.class')&&/PROVIDERS|providerClasses/.test(refresh),'Shared updates include '+spec.provider);
assert.match(disabled,/refreshAll\(context\)/,'Removing one shape preserves updates for remaining widgets');
assert.doesNotMatch(disabled,/scheduleRollover\(context, false\)/,'Deleting one provider cannot cancel every shape\'s alarm');
assert.match(provider,/new Intent\(context, PracticeStreakWidget\.class\)\.setAction\(REFRESH\)/,'All shapes share a single explicit rollover receiver');
assert.match(render,/PracticeStreakLayoutModel\.select\(/,'Actual rendering chooses layout from dimensions');
for(const spec of specs)assert(provider.includes('R.layout.'+spec.layout),'Native renderer can select '+spec.kind);
for(const spec of specs.filter(item=>item.provider!=='PracticeStreakWidget'))assert.match(java(spec.provider),/extends PracticeStreakWidget/,'Shape reuses the same streak/snapshot implementation');
console.log('PASS three-provider refresh, resize and shared midnight-alarm contracts');

const art=withoutComments(java('PracticeStreakArtwork')),assetHashes=[];
for(const source of [provider,art])for(const reference of source.matchAll(/R\.(drawable|layout|string|plurals)\.([a-z0-9_]+)/g))assert(resourceExists(reference[1],reference[2]),'Native resource resolves: '+reference[0]);
const poses=[];
for(const name of ['ready','secured','sleepy']){
 const file=path.join(res,'drawable-nodpi','widget_daily_golem_'+name+'.png'),info=pngInfo(fs.readFileSync(file)),area=info.width*info.height;
 assert(info.width>=256&&info.width<=2048&&info.width===info.height,'Square 256–2048px production '+name+' pose');
 assert(info.nonzero>area*.03,'Visible detailed '+name+' pose');assert(info.transparent>area*.05,'Real background transparency for '+name);
 assert(info.borderMaxAlpha<=8,'Transparent outer border for '+name);
 assert(info.bounds[0]>0&&info.bounds[1]>0&&info.bounds[2]<info.width-1&&info.bounds[3]<info.height-1,'Uncropped pose margins for '+name);
 assert(art.includes('R.drawable.widget_daily_golem_'+name),'Native pose reference for '+name);poses.push(info);
 console.log('PASS '+name+' RGBA pose ('+info.width+'×'+info.height+'), visible alpha bounds and transparent margins');
}
assert.equal(new Set(poses.map(pose=>pose.pixelHash)).size,3,'Three genuinely distinct decoded pose images');
assert.equal(new Set(poses.map(pose=>pose.silhouetteHash)).size,3,'Three distinct pose silhouettes');
const resourceBody=body(art,'static int resourceFor('),mapping={},pending=[];let defaultCase=false;
for(const token of resourceBody.matchAll(/case\s+([A-Z_]+)\s*:|\b(default)\s*:|return\s+R\.drawable\.([a-z0-9_]+)\s*;/g)){
 if(token[1])pending.push(token[1]);else if(token[2])defaultCase=true;else {for(const status of pending.splice(0))mapping[status]=token[3];if(defaultCase){mapping.DEFAULT=token[3];defaultCase=false;}}
}
for(const [status,resource]of Object.entries({SETUP:'ready',START:'ready',READY:'ready',SECURED:'secured',MILESTONE:'secured',COMEBACK:'sleepy'}))assert.equal(mapping[status]||mapping.DEFAULT,'widget_daily_golem_'+resource,'Native pose for '+status);
console.log('PASS native status-to-pose mapping');
for(const name of ['stone','prismatic']){
 const file=path.join(res,'drawable-nodpi','widget_daily_golem_'+name+'.webp'),bytes=fs.readFileSync(file),info=webpInfo(bytes);
 assert(info.width>=128&&info.height>=128&&info.width<=4096&&info.height<=4096,'Bounded decoded dimensions for '+name);assert(info.alpha,'Golem '+name+' retains its transparent background');
 const original=require('./web-source.cjs').resolve('daily-golem-'+name+'-v2.webp');
 assert(bytes.equals(fs.readFileSync(original)),'Widget uses the exact approved in-game '+name+' artwork');
 assetHashes.push(crypto.createHash('sha256').update(bytes).digest('hex'));assert(art.includes('R.drawable.widget_daily_golem_'+name),'Native loader references '+name);
 console.log('PASS exact in-game '+name+' WebP ('+info.width+'×'+info.height+', alpha)');
}
assert.equal(new Set(assetHashes).size,2,'Normal and prismatic artwork are distinct assets');
assert.match(art,/inJustDecodeBounds\s*=\s*true/);assert.match(art,/inScaled\s*=\s*false/);assert.match(art,/inSampleSize\s*=/);
assert.match(art,/Bitmap\.Config\.ARGB_8888/,'Transparent output bitmap');assert.match(art,/Math\.min\(/,'Fit artwork without stretching');
assert.doesNotMatch(art,/Bitmap\.Config\.RGB_565|crystal_buddy|drawMiner/,'Only the approved detailed Golem art reaches the widget');
const outputSize=/static final int (?:SIZE|ART_SIZE|OUTPUT_SIZE|TARGET_SIZE)\s*=\s*(\d+)/.exec(art)?.[1]||/createBitmap\(\s*(\d+)\s*,\s*\1/.exec(art)?.[1];
assert(outputSize&&Number(outputSize)<=360,'Each RemoteViews image stays at most 360px/518400 raw bytes');
console.log('PASS sampled, aspect-preserving and bounded native artwork loader source');
console.log('Static widget layout/resource checks passed. Android compilation and device rendering were not performed.');
