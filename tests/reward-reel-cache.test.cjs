const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const events={},stored=new Map();let online=true,fetches=0;
 const cacheName='lm-reward-reels-art-r293',oldRevision='caption-art-r293',newRevision='reel-style-r308';
 const reelUrl=(tier,revision)=>`https://game.test/patreon-reels/v285/ja/tier-${tier}.mp4${revision?'?rev='+revision:''}`;
 const video=bytes=>new Response(new Uint8Array(bytes),{headers:{'Content-Type':'video/mp4'}});
 const narratedKey='lm-reward-reels-v285'+reelUrl(1);
 stored.set(narratedKey,video([99,99,99]));
 for(const tier of [1,2,3])stored.set(cacheName+reelUrl(tier,oldRevision),video([tier,tier,tier]));
 const context={URL,Request,Response,Headers,console,Set,Map,Date,Promise,
  self:{location:{origin:'https://game.test',href:'https://game.test/sw.js'},addEventListener:(name,fn)=>events[name]=fn},
  caches:{open:async name=>({match:async request=>stored.get(name+request.url)?.clone(),put:async(request,response)=>stored.set(name+request.url,response)})},
  fetch:async request=>{
   assert(!request.headers.has('range'));assert.equal(request.cache,'reload');
   assert.equal(request.url,reelUrl(1,newRevision),'Only the replaced Tier 1 media needs a new network fetch');
   assert(online);fetches++;return video([0,1,2,3,4,5]);
  }
 };
 const source=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
 const shell=vm.runInNewContext(source+'\n;({staged:essentialShell(),required:CRITICAL_SHELL})',context);
 const poster='./patreon-reels/v285/tier-1.jpg';
 assert(shell.staged.includes(poster),'The complete update stages the new Tier 1 poster');
 assert(!shell.required.includes(poster),'Older rollback builds may predate cached posters');
 async function request(tier,revision,range){
  let promise;
  events.fetch({request:new Request(reelUrl(tier,revision),{headers:range?{Range:range}:{}}),respondWith:value=>promise=value});
  return promise;
 }
 const bytes=async response=>[...new Uint8Array(await response.arrayBuffer())];
 let response=await request(1,oldRevision,'bytes=0-2');
 assert.equal(response.status,206);assert.deepEqual(await bytes(response),[0,1,2]);
 online=false;
 response=await request(1,null,'bytes=3-');
 assert.equal(response.status,206);assert.deepEqual(await bytes(response),[3,4,5]);
 response=await request(1,newRevision,'bytes=20-');assert.equal(response.status,416);
 for(const tier of [2,3]){
  response=await request(tier,newRevision,'bytes=0-1');
  assert.equal(response.status,206);assert.deepEqual(await bytes(response),[tier,tier]);
 }
 assert.equal(fetches,1);
 assert(stored.has(cacheName+reelUrl(1,newRevision)));
 assert.deepEqual(await bytes(stored.get(cacheName+reelUrl(1,oldRevision)).clone()),[1,1,1],'Previous Tier 1 bytes remain available for rollback');
 assert.deepEqual(await bytes(stored.get(narratedKey).clone()),[99,99,99],'Unrelated old media is not rewritten');
 console.log('PASS Tier 1 refresh, offline byte ranges, unchanged Tier 2/3 caches, and rollback compatibility');
})().catch(e=>{console.error(e);process.exitCode=1;});
